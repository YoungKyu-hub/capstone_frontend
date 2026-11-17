// 승부예측 저장 · 채점 · 랭킹 (Firestore + 서버 함수 settle_predictions)
//
// predictions/{uid}_{league}_{gameId}
//   앱이 씀: uid, league, gameId, date, home, away, pick("home"|"away"|"draw"), demo, settled(false), updatedAt
//   서버가 채점: settled(true), result("hit"|"miss"|"void"), points, bonus, reason
// 포인트는 서버만 바꿈 (보안 규칙으로 막음). 규칙은 서버 settle.py 와 같음:
//   적중 +100P, 무승부 적중 +300P, AI 승률 50% 미만 팀 적중 시 이변 보너스 (50−승률)×4
import { useEffect, useState } from "react";
import {
    collection,
    doc,
    getDocs,
    limit,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    where,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions } from "../firebase";
import { leagueDocs } from "./firestoreData";

export const POINTS = { hit: 100, draw: 300, upsetRate: 4 };

export const ACHIEVEMENTS = [
    { id: "first_hit", icon: "🏆", label: "첫 적중" },
    { id: "streak_5", icon: "🔥", label: "5연속 적중" },
    { id: "rate_60", icon: "⚾", label: "승률 60% 달성" },
    { id: "predict_100", icon: "🎯", label: "예측 100회 참여" },
];

export const predictionId = (uid, league, gameId) => `${uid}_${league}_${gameId}`;

// 화면의 선택값(팀 이름 | "draw") ↔ 저장값("home" | "away" | "draw")
export const sideOf = (item, value) =>
    value === "draw" ? "draw" : value === item.home ? "home" : value === item.away ? "away" : null;
export const valueOf = (item, side) =>
    side === "home" ? item.home : side === "away" ? item.away : side === "draw" ? "draw" : undefined;

// 경기 시작 시각 (한국 시간) — "2026-06-04" + "18:30"
export function gameStart(date, time) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(time || ""));
    if (!date || !m) return null;
    return new Date(`${date}T${m[1].padStart(2, "0")}:${m[2]}:00+09:00`);
}

// 예상 보너스 (적중했을 때) — 화면 안내용
export function expectedPoints(item, side) {
    if (!side) return null;
    if (side === "draw") return POINTS.draw;
    const prob = side === "home" ? item.ai?.homeWinProb : item.ai?.awayWinProb;
    const bonus = prob != null && prob < 50 ? Math.round(((50 - prob) * POINTS.upsetRate) / 10) * 10 : 0;
    return POINTS.hit + bonus;
}

// 로그인 사용자 uid (로그아웃하면 null)
export function useAuthUid() {
    const [uid, setUid] = useState(auth.currentUser?.uid ?? null);
    useEffect(() => onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null)), []);
    return uid;
}

export async function savePrediction({ league, date, item, side, demo }) {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("로그인이 필요해요");
    if (!item.gameId) throw new Error("경기 정보가 없어요");
    await setDoc(
        doc(db, "predictions", predictionId(uid, league, item.gameId)),
        {
            uid,
            league,
            gameId: item.gameId,
            date,
            home: item.home,
            away: item.away,
            pick: side,
            demo: !!demo,
            settled: false,
            updatedAt: serverTimestamp(), // 서버는 이 시각으로 마감(경기 시작) 전인지 확인
        },
        { merge: true }
    );
}

// 내 예측 전부 (실시간) → { kbo: {gameId: 예측}, futures: {...} }
export function useMyPredictions() {
    const uid = useAuthUid();
    const [state, setState] = useState({ byLeague: { kbo: {}, futures: {} }, loading: true });
    useEffect(() => {
        if (!uid) {
            setState({ byLeague: { kbo: {}, futures: {} }, loading: false });
            return undefined;
        }
        const q = query(collection(db, "predictions"), where("uid", "==", uid));
        return onSnapshot(
            q,
            (snap) => {
                const byLeague = { kbo: {}, futures: {} };
                snap.forEach((d) => {
                    const p = d.data();
                    if (!byLeague[p.league]) byLeague[p.league] = {};
                    byLeague[p.league][p.gameId] = p;
                });
                setState({ byLeague, loading: false });
            },
            (e) => {
                console.warn("[predictions] 읽기 실패", e);
                setState((s) => ({ ...s, loading: false }));
            }
        );
    }, [uid]);
    return state;
}

// 서버에 채점 요청 → { settled, points, pending, results }
// demoUpTo: 시연 모드 '결과 공개' 때 기준일 (그날까지의 시연 예측도 채점)
export async function settleMine(demoUpTo) {
    const fn = httpsCallable(functions, "settle_predictions");
    const res = await fn(demoUpTo ? { demoUpTo } : {});
    return res.data;
}

// 내 사용자 문서 (포인트·통계·업적·순위, 실시간)
export function useMyUser() {
    const uid = useAuthUid();
    const [user, setUser] = useState(null);
    useEffect(() => {
        if (!uid) {
            setUser(null);
            return undefined;
        }
        return onSnapshot(
            doc(db, "users", uid),
            (s) => setUser(s.exists() ? { uid, ...s.data() } : { uid }),
            (e) => console.warn("[users] 읽기 실패", e)
        );
    }, [uid]);
    return user;
}

// 전체 랭킹 (서버가 만든 leaderboard/users, 상위 50명)
export function useLeaderboard() {
    const [board, setBoard] = useState({ top: [], total: 0, loading: true });
    useEffect(
        () =>
            onSnapshot(
                doc(db, "leaderboard", "users"),
                (s) => setBoard({ ...(s.data() || { top: [], total: 0 }), loading: false }),
                (e) => {
                    console.warn("[leaderboard] 읽기 실패", e);
                    setBoard((b) => ({ ...b, loading: false }));
                }
            ),
        []
    );
    return board;
}

// 기준일 다음으로 경기가 있는 날짜 (시연 모드 '다음 경기일로')
export async function fetchNextScheduleDate(league, after) {
    const q = query(
        collection(db, leagueDocs(league).schedules),
        where("date", ">", after),
        orderBy("date"),
        limit(1)
    );
    const snap = await getDocs(q);
    return snap.empty ? null : snap.docs[0].data().date || snap.docs[0].id;
}
