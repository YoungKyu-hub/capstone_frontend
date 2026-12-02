import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    FlatList,
    StyleSheet,
    ScrollView,
    StatusBar,
    ActivityIndicator,
    Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import KboTitle from "../components/KboTitle";
import TeamLogo from "../components/TeamLogo";
import WeatherSheet from "../components/WeatherSheet";
import PowerAnalysisModal from "../components/PowerAnalysisModal";
import { analyzeMatch } from "../utils/powerAnalysis";
import { weatherIcon, rainLevel, isObserved, totalPcp } from "../utils/weather";
import { stadiumOf } from "../utils/stadiums";
import { WEATHER } from "../data/predictMock";
import MomStrip from "../components/MomStrip";
import { useDemo } from "../context/DemoContext";
import { UserContext } from "../context/UserContext";
import {
    useMyPredictions,
    useAuthUid,
    savePrediction,
    settleMine,
    fetchNextScheduleDate,
    sideOf,
    valueOf,
    gameStart,
    expectedPoints,
} from "../utils/predictions";
import { rateGame } from "../utils/playerRating";
import {
    useFirestoreDoc,
    useMonthSchedules,
    useTeamData,
    fetchLatestScheduleDate,
    leagueDocs,
    leagueKey,
} from "../utils/firestoreData";
import LeagueToggle from "../components/LeagueToggle";
import { useLeague } from "../context/LeagueContext";

// ===== 디자인 색상 (RankingScreen과 동일) =====
const COLORS = {
    bg: "#181829",
    card: "#222232",
    chip: "#2C2C3E",
    text: "#FFFFFF",
    subText: "#C4C4C4",
    divider: "#2C2C3E",
    accent: "#E8826B",
    rowDirect: "#1E2A4A",
    result: "#3BA98B", // 경기 결과 표시 색 (내 선택 주황과 구분)
};

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

// Firestore 날짜: "2026-06-04" → "6/4 (목)"
const kboLabel = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return `${m}/${d} (${WEEK[new Date(y, m - 1, d).getDay()]})`;
};

// 팀 원 + 이름 + 홈/원정 표시
function TeamBadge({ team, side }) {
    return (
        <View style={styles.badge}>
            <View style={styles.badgeCircle}>
                <TeamLogo team={team} size={44} />
            </View>
            <Text style={styles.badgeName}>{team}</Text>
            <Text style={styles.badgeSide}>{side}</Text>
        </View>
    );
}

// 경기 시간대 날씨: Firestore(weather.py 관측) → 없으면 임시 예보 데이터
const hourlyOf = (item, key) => item?.weather?.hourly || WEATHER[key] || null;

// 카드 안 날씨 칩: 아이콘 + 기온 + 강수확률(예보) 또는 강수량(관측) (누르면 날씨 바텀시트)
function WeatherChip({ stadium, hourly, onPress }) {
    // 돔구장은 날씨 영향 없음 → 누를 수 없게
    if (stadium?.dome) {
        return (
            <View style={styles.weatherChip}>
                <Ionicons name="home-outline" size={13} color={COLORS.subText} />
                <Text style={styles.weatherChipText}>돔구장</Text>
            </View>
        );
    }
    if (!hourly || hourly.length === 0) return null;

    const start = hourly[0];
    const observed = isObserved(hourly);
    const rainy = observed ? totalPcp(hourly) > 0 : rainLevel(hourly) === "high";

    return (
        <TouchableOpacity
            style={[styles.weatherChip, rainy && styles.weatherChipRain]}
            onPress={onPress}
            activeOpacity={0.8}
        >
            <Ionicons
                name={rainy ? "umbrella" : weatherIcon(start)}
                size={13}
                color={rainy ? COLORS.accent : "#FFD36B"}
            />
            <Text style={styles.weatherChipText}>
                {observed
                    ? `${start.tmp}°${rainy ? ` · ${totalPcp(hourly)}mm` : ""}`
                    : `${start.tmp}° · ${Math.max(...hourly.map((h) => h.pop))}%`}
            </Text>
        </TouchableOpacity>
    );
}

// ===== AI 예측 코멘트 (백엔드 ai_comment.py 가 Claude API 로 만들어 schedules 에 저장) =====
// item.ai = { comment, homeWinProb, awayWinProb, model }
const aiCommentOf = (item) => item.ai?.comment || item.aiComment || "";

// 코멘트 → 문장 목록 ("…습니다. …입니다." → ["…습니다.", "…입니다."])
const splitSentences = (text) =>
    String(text || "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/([.!?])\s+/g, "$1\n") // 문장 끝(. ! ?) 뒤 공백에서만 나눔 → ".550" 같은 승률은 안 끊김
        .split("\n")
        .filter(Boolean);

// 숫자 근거(전적·승률·퍼센트·연승연패·ELO)를 굵게 → 한눈에 보이게
const HIGHLIGHT = /(\d+승\s?\d+패(?:\s?\d+무)?|\d+연[승패]|\d+(?:\.\d+)?%|\.\d{3}|ELO\s?\d+|\d{4}점?)/g;
function HighlightText({ text, style }) {
    const parts = String(text).split(HIGHLIGHT);
    return (
        <Text style={style}>
            {parts.map((part, i) =>
                i % 2 === 1 ? (
                    <Text key={i} style={styles.aiHighlight}>
                        {part}
                    </Text>
                ) : (
                    part
                )
            )}
        </Text>
    );
}

// 코멘트 본문: 처음엔 첫 문장만 (간략히), "자세히 보기" 누르면 문장마다 줄을 나눠 전부
function AiCommentBody({ text, caption }) {
    const [open, setOpen] = useState(false);
    const sentences = splitSentences(text);
    if (sentences.length === 0) return null;
    const canToggle = sentences.length > 1;
    return (
        <View>
            {open || !canToggle ? (
                sentences.map((line, i) => (
                    <View key={i} style={[styles.aiLine, i > 0 && { marginTop: 6 }]}>
                        {sentences.length > 1 && <View style={styles.aiDot} />}
                        <HighlightText text={line} style={[styles.aiComment, { flex: 1 }]} />
                    </View>
                ))
            ) : (
                <HighlightText text={sentences[0]} style={styles.aiComment} />
            )}
            {open && !!caption && <Text style={styles.aiCaption}>{caption}</Text>}
            {canToggle && (
                <TouchableOpacity
                    style={styles.aiToggle}
                    onPress={() => setOpen((v) => !v)}
                    hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel={open ? "AI 코멘트 간략히 보기" : "AI 코멘트 자세히 보기"}
                >
                    <Text style={styles.aiToggleText}>
                        {open ? "간략히 보기" : "자세히 보기"}
                    </Text>
                    <Ionicons name={open ? "chevron-up" : "chevron-down"} size={14} color={COLORS.accent} />
                </TouchableOpacity>
            )}
        </View>
    );
}

// 예측 전 카드: 코멘트 + 예상 승률
function AiBox({ item }) {
    const text = aiCommentOf(item);
    if (!text) return null;
    const ai = item.ai;
    return (
        <View style={styles.aiBox}>
            <View style={styles.aiHeader}>
                <Text style={styles.aiTitle}>AI 참고 멘트</Text>
                {ai?.homeWinProb != null && (
                    <Text style={styles.aiProb}>
                        {item.home} {ai.homeWinProb}% : {ai.awayWinProb}% {item.away}
                    </Text>
                )}
            </View>
            <AiPickLine pick={aiPickOf(item)} />
            <AiCommentBody text={text} caption={ai?.model ? "Claude AI 작성 · 전력분석 기준 참고용" : ""} />
        </View>
    );
}

// AI 가 직접 예상한 승리 팀 (서버 ai_comment.py 가 ai.aiPick 에 팀 이름 저장, 없는 예전 코멘트는 표시 안 함)
function aiPickOf(item) {
    const pick = item.ai?.aiPick;
    return pick === item.home || pick === item.away ? pick : null;
}

function AiPickLine({ pick, verdict }) {
    if (!pick) return null;
    return (
        <View style={styles.aiPickRow}>
            <Text style={styles.aiPickLabel}>AI 예상 승리</Text>
            <TeamLogo team={pick} size={18} />
            <Text style={styles.aiPickTeam}>{pick}</Text>
            {verdict && (
                <Text style={[styles.aiPickVerdict, { color: verdict === "hit" ? COLORS.result : COLORS.subText }]}>
                    {verdict === "hit" ? "✓ 적중" : "✗ 빗나감"}
                </Text>
            )}
        </View>
    );
}

// 경기 종료 카드: 경기 전 AI 예측이 맞았는지
function AiResultBox({ item, outcome }) {
    const ai = item.ai;
    if (!ai?.comment) return null;
    const fav =
        ai.homeWinProb > ai.awayWinProb ? item.home : ai.awayWinProb > ai.homeWinProb ? item.away : null;
    const favProb = Math.max(ai.homeWinProb, ai.awayWinProb);
    let verdict = null;
    if (fav && outcome !== "draw") verdict = fav === outcome ? "hit" : "miss";
    return (
        <View style={[styles.aiBox, { marginBottom: 12 }]}>
            <View style={styles.aiHeader}>
                <Text style={styles.aiTitle}>경기 전 AI 예측</Text>
                <Text style={[styles.aiProb, verdict === "hit" && { color: COLORS.result }]}>
                    {fav ? `${fav} 우세 ${favProb}%` : "박빙 50%"}
                    {verdict === "hit" ? " · ✓ 적중" : verdict === "miss" ? " · ✗ 빗나감" : ""}
                </Text>
            </View>
            <AiPickLine
                pick={aiPickOf(item)}
                verdict={aiPickOf(item) && outcome !== "draw" ? (aiPickOf(item) === outcome ? "hit" : "miss") : null}
            />
            <AiCommentBody text={ai.comment} caption="Claude AI 작성 · 경기 전 기록 기준" />
        </View>
    );
}

// 퓨처스 교류전(소프트뱅크)·올스타전 표시 — 순위·ELO 에는 안 들어가는 경기
function ExchangeChip({ item }) {
    if (!item.exchange) return null;
    return (
        <View style={[styles.futuresChip, { marginLeft: 6 }]}>
            <Text style={styles.futuresChipText}>{item.exchange === "올스타" ? "올스타전" : "교류전"}</Text>
        </View>
    );
}

// 경기 시각 · 구장 한 줄 (끝난 경기·취소 경기 카드 상단 아래)
function GameMeta({ item }) {
    const stadium = item.stadium || stadiumOf(item)?.name;
    if (!item.time && !stadium) return null;
    return (
        <Text style={styles.metaText} numberOfLines={1}>
            🕒 {item.time || "시간 미정"}
            {stadium ? `  ·  ${stadium}` : ""}
        </Text>
    );
}

// ===== 경기 종료 카드: 점수 + 내 선택/실제 결과 + MOM =====
// 끝난 경기 카드 아래: 받은 포인트 / 채점 대기 / 무효
function PointLine({ pred }) {
    if (!pred) return null;
    let text;
    let color = COLORS.subText;
    if (!pred.settled) text = "채점 대기 중 · 결과가 나오면 자동으로 포인트가 지급돼요";
    else if (pred.result === "hit") {
        text = `+${pred.points}P 획득${pred.bonus ? `  (이변 보너스 +${pred.bonus}P 포함)` : ""}`;
        color = COLORS.result;
    } else if (pred.result === "miss") text = "0P · 아쉽게 빗나갔어요";
    else text = pred.reason === "late" ? "무효 · 경기 시작 후에 한 예측이에요" : "무효 · 취소된 경기예요";
    return <Text style={[styles.pointLine, { color }]}>{text}</Text>;
}

function FinishedCard({ item, score, mom, momLoading, picked, pred, options, onOpenRatings, onWeather }) {

    // 실제 결과: 홈팀 이름 / 원정팀 이름 / "draw"
    const outcome =
        score.home > score.away ? item.home : score.away > score.home ? item.away : "draw";
    const hit = picked === outcome;

    let status = { text: "예측 안 함", style: styles.statusNone };
    if (pred?.result === "void") status = { text: "무효", style: styles.statusNone };
    else if (picked) {
        status = hit
            ? { text: "✓ 예측 적중", style: styles.statusHit }
            : { text: "✗ 예측 실패", style: styles.statusMiss };
    }

    return (
        <View style={styles.card}>
            {/* 상단: 경기 종료 + 적중 여부 */}
            <View style={styles.topRow}>
                <View style={styles.finalChip}>
                    <Text style={styles.finalChipText}>경기 종료</Text>
                </View>
                <ExchangeChip item={item} />
                <View style={{ flex: 1 }} />
                <WeatherChip stadium={stadiumOf(item)} hourly={item.weather?.hourly} onPress={onWeather} />
                <View style={[styles.statusBadge, status.style]}>
                    <Text style={styles.statusText}>{status.text}</Text>
                </View>
            </View>
            <GameMeta item={item} />

            {/* 팀 + 점수 */}
            <View style={styles.vsRow}>
                <TeamBadge team={item.home} side="홈" />
                <View style={styles.scoreBox}>
                    <Text style={[styles.scoreNum, score.home < score.away && styles.scoreLose]}>
                        {score.home}
                    </Text>
                    <Text style={styles.scoreColon}>:</Text>
                    <Text style={[styles.scoreNum, score.away < score.home && styles.scoreLose]}>
                        {score.away}
                    </Text>
                </View>
                <TeamBadge team={item.away} side="원정" />
            </View>

            {/* 승/무/패: 내 선택(주황) / 실제 결과(초록) */}
            <View style={styles.buttonContainer}>
                {options.map((opt) => {
                    const isPicked = picked === opt.value;
                    const isResult = outcome === opt.value;
                    return (
                        <View
                            key={opt.value}
                            style={[
                                styles.predictButton,
                                isPicked && styles.selected,
                                isResult && styles.resultButton,
                                isPicked && isResult && styles.hitButton,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.buttonText,
                                    !isPicked && !isResult && styles.buttonTextDim,
                                ]}
                            >
                                {isPicked && isResult ? "✓ " : ""}
                                {opt.label}
                            </Text>
                        </View>
                    );
                })}
            </View>

            {/* 색 안내 */}
            <View style={styles.legendRow}>
                <View style={[styles.legendDot, { backgroundColor: COLORS.accent }]} />
                <Text style={styles.legendText}>내 선택</Text>
                <View style={[styles.legendDot, { backgroundColor: COLORS.result, marginLeft: 12 }]} />
                <Text style={styles.legendText}>경기 결과</Text>
            </View>

            {/* 받은 포인트 */}
            <PointLine pred={pred} />

            {/* 경기 전 AI 예측 (있으면) */}
            <AiResultBox item={item} outcome={outcome} />

            {/* MOM (경기 기록이 있는 경기만) */}
            {momLoading ? (
                <ActivityIndicator color={COLORS.accent} style={{ marginVertical: 12 }} />
            ) : (
                <MomStrip mom={mom} />
            )}

            {/* 전체 평점 화면으로 */}
            {onOpenRatings ? (
                <TouchableOpacity style={styles.ratingsLink} onPress={onOpenRatings} hitSlop={8}>
                    <Text style={styles.ratingsLinkText}>전체 평점 보기 ›</Text>
                </TouchableOpacity>
            ) : (
                !momLoading && <Text style={styles.noBoxText}>경기 기록이 아직 없어요</Text>
            )}
        </View>
    );
}

// Firestore 경기 종료 카드: games/<gameId> 에서 박스스코어를 읽어 MOM 계산
function FirestoreFinishedCard({ item, picked, pred, options, navigation, onWeather, league }) {
    const { data: game, loading } = useFirestoreDoc(
        leagueDocs(league).games,
        item.hasBox ? item.gameId : null
    );
    const mom = useMemo(
        () =>
            game?.box
                ? rateGame({ home: item.home, away: item.away, score: game.score, box: game.box }).mom
                : null,
        [game, item.home, item.away]
    );

    return (
        <FinishedCard
            item={item}
            score={item.score}
            mom={mom}
            momLoading={loading}
            picked={picked}
            pred={pred}
            options={options}
            onWeather={onWeather}
            onOpenRatings={
                item.hasBox
                    ? () =>
                          navigation.navigate("GameRating", { source: "firestore", gameId: item.gameId, league })
                    : null
            }
        />
    );
}

// 취소된 경기 카드
function CanceledCard({ item, onWeather }) {
    return (
        <View style={styles.card}>
            <View style={styles.topRow}>
                <View style={styles.finalChip}>
                    <Text style={styles.finalChipText}>경기 취소</Text>
                </View>
                <ExchangeChip item={item} />
                <View style={{ flex: 1 }} />
                {/* 우천취소 경기는 그 시간 실제 비를 볼 수 있게 */}
                <WeatherChip stadium={stadiumOf(item)} hourly={item.weather?.hourly} onPress={onWeather} />
            </View>
            <GameMeta item={item} />
            <View style={[styles.vsRow, { marginBottom: 4 }]}>
                <TeamBadge team={item.home} side="홈" />
                <Text style={[styles.vsText, { color: COLORS.subText }]}>VS</Text>
                <TeamBadge team={item.away} side="원정" />
            </View>
            <Text style={styles.canceledNote}>{item.note || "취소"}</Text>
        </View>
    );
}

export default function PredictScreen({ navigation }) {
    const { isFutures } = useLeague();
    const lg = leagueKey(isFutures); // "kbo" | "futures" — 1군·퓨처스 모두 같은 화면 흐름
    // 내 예측: Firestore predictions (로그인 사용자, 실시간). gameId 없는 임시 경기만 화면 안에 기억
    const [selectedPredict, setSelectedPredict] = useState({});
    const uid = useAuthUid();
    const { byLeague } = useMyPredictions();
    const myPreds = byLeague[lg] || {};

    // 시연 모드: 기준일(리그별)을 '오늘'로 보고 그날·이후 경기는 결과를 숨긴 채 예측
    const { demo, setDate: setDemoDate } = useDemo();
    const demoOn = demo.enabled;
    const demoBase = demoOn ? demo.dates[lg] || null : null;
    const [revealing, setRevealing] = useState(false);
    const { setAwardHold } = useContext(UserContext);

    // 화면을 열면 결과가 난 내 예측을 채점 (실제 경기 — 새벽 자동 정산을 기다리지 않게)
    useEffect(() => {
        if (!uid) return;
        settleMine().catch((e) => console.warn("[settle] 실패", e?.message));
    }, [uid]);

    // ===== Firestore 일정 (KBO: schedules, 퓨처스: futures_schedules) =====
    // 처음엔 이번 달, 데이터가 있는 가장 최근 날짜를 찾으면 그 달·그 날짜로 이동
    const now = new Date();
    const [kboMonth, setKboMonth] = useState({ year: now.getFullYear(), month: now.getMonth() });
    const [kboDate, setKboDate] = useState(null);
    const {
        data: monthGames,
        loading: kboLoading,
        error: kboError,
        reload: kboReload,
    } = useMonthSchedules(kboMonth.year, kboMonth.month, true, lg);

    // 데이터가 있는 가장 최근 경기 날짜 ("최근 경기로 돌아가기" 버튼에서도 씀)
    // 리그를 바꾸면 그 리그의 최근 경기 날짜로 다시 이동
    const [latestDate, setLatestDate] = useState(null);
    useEffect(() => {
        setLatestDate(null);
        setKboDate(null);
        setPickEdge("last");
        fetchLatestScheduleDate(lg)
            .then((latest) => {
                if (!latest) return;
                setLatestDate(latest);
                const [y, m] = latest.split("-").map(Number);
                // 오늘 날짜에 경기 데이터가 없으면 최근 데이터 날짜로
                const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                if (latest < todayIso) {
                    setKboMonth({ year: y, month: m - 1 });
                    setKboDate(latest);
                }
            })
            .catch((e) => console.warn("[firestore] 최근 일정 날짜 읽기 실패", e));
    }, [lg]);

    // 월 이동: › 다음 달은 그 달 첫 경기, ‹ 이전 달은 그 달 마지막 경기를 고름
    const [pickEdge, setPickEdge] = useState("last"); // "first" | "last"
    const moveMonth = (delta) => {
        setKboMonth(({ year, month }) => {
            const d = new Date(year, month + delta, 1);
            return { year: d.getFullYear(), month: d.getMonth() };
        });
        setKboDate(null);
        setPickEdge(delta > 0 ? "first" : "last");
    };

    // 데이터 없는 달에서 "최근 경기로 돌아가기"
    const goLatest = async () => {
        try {
            const latest = latestDate || (await fetchLatestScheduleDate(lg));
            if (!latest) return;
            setLatestDate(latest);
            const [y, m] = latest.split("-").map(Number);
            setKboMonth({ year: y, month: m - 1 });
            setKboDate(latest);
            setPickEdge("last");
        } catch (e) {
            console.warn("[firestore] 최근 일정 날짜 읽기 실패", e);
        }
    };

    // 이 달 날짜만 (달을 바꾸는 중엔 이전 달 데이터가 잠깐 남아 있어서 걸러 냄)
    const kboYm = `${kboMonth.year}-${String(kboMonth.month + 1).padStart(2, "0")}`;
    const kboDates = useMemo(
        () => Object.keys(monthGames).filter((d) => d.startsWith(kboYm)).sort(),
        [monthGames, kboYm]
    );
    // 고른 날짜가 이 달에 없으면 이 달의 첫/마지막 경기 날짜
    const activeKboDate = kboDates.includes(kboDate)
        ? kboDate
        : pickEdge === "first"
        ? kboDates[0]
        : kboDates[kboDates.length - 1];

    const selectedDate = activeKboDate;
    const setSelectedDate = setKboDate;
    const dates = kboDates;
    const dateLabel = (d) => (d ? kboLabel(d) : "");
    const games = (activeKboDate && monthGames[activeKboDate]) || [];

    // 시연 모드를 처음 켰을 때 기준일이 없으면 지금 보고 있는 날짜로
    useEffect(() => {
        if (demoOn && !demo.dates[lg] && selectedDate) setDemoDate(lg, selectedDate);
    }, [demoOn, lg, selectedDate]);

    // 시연 모드 '결과 공개': 기준일 경기 채점 → 기준일을 다음 경기일로
    const revealDemo = async () => {
        if (!uid) return Alert.alert("로그인이 필요해요");
        if (!demoBase || revealing) return;
        setRevealing(true);
        setAwardHold(true); // 결과 팝업을 먼저 → 닫으면 업적 팝업
        try {
            const res = await settleMine(demoBase);
            const mine = (res.results || []).filter((r) => r.date === demoBase && r.league === lg);
            const hits = mine.filter((r) => r.result === "hit").length;
            const pts = mine.reduce((a, r) => a + (r.points || 0), 0);
            const next = await fetchNextScheduleDate(lg, demoBase);
            if (next) setDemoDate(lg, next);
            setSelectedDate(demoBase); // 방금 공개한 날 결과를 보여 줌
            Alert.alert(
                "결과 공개",
                (mine.length ? `${mine.length}경기 중 ${hits}경기 적중 · +${pts}P` : "이 날 예측한 경기가 없어요") +
                    (next ? `\n\n다음 기준일: ${kboLabel(next)}` : "\n\n마지막 경기일이에요"),
                [{ text: "확인", onPress: () => setAwardHold(false) }],
                { cancelable: true, onDismiss: () => setAwardHold(false) }
            );
        } catch (e) {
            setAwardHold(false);
            Alert.alert("결과 공개 실패", e?.message || "잠시 후 다시 시도해 주세요");
        } finally {
            setRevealing(false);
        }
    };

    // 전력분석: 순위표 + ELO + 팀간 승패표 (Firestore, 리그별)
    const { teamStats, h2h } = useTeamData(true, lg);

    // 날짜 칩: 첫 날짜면 왼쪽 끝, 마지막 날짜면 오른쪽 끝이 보이도록
    const dateScroll = useRef(null);
    const scrollChipsToEdge = (animated) => {
        if (dates.length === 0) return;
        if (selectedDate === dates[0]) dateScroll.current?.scrollTo({ x: 0, animated });
        else if (selectedDate === dates[dates.length - 1]) dateScroll.current?.scrollToEnd({ animated });
    };
    // 달이 바뀌어 칩이 새로 그려졌을 때 (칩 개수가 같으면 onContentSizeChange 가 안 불려서 따로)
    useEffect(() => {
        const t = setTimeout(() => scrollChipsToEdge(false), 0);
        return () => clearTimeout(t);
    }, [kboYm, kboDates.length, lg]);
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedMatch, setSelectedMatch] = useState(null);
    const [weatherVisible, setWeatherVisible] = useState(false);
    const [weatherMatch, setWeatherMatch] = useState(null);

    const renderGameCard = ({ item }) => {
        // 예측 저장 키: gameId (퓨처스는 1군과 같은 gameId 가 있을 수 있어 "futures:" 붙임)
        const predictKey = `${isFutures ? "futures:" : ""}${item.gameId || `${selectedDate}-${item.id}`}`;
        const pred = item.gameId ? myPreds[item.gameId] : null;
        const picked = pred ? valueOf(item, pred.pick) : selectedPredict[predictKey];
        // 시연 모드: 기준일·이후 경기는 결과를 숨기고 예측 가능 / 실제: 경기 시작 전까지만
        const hideResult = demoOn && demoBase && selectedDate >= demoBase;
        const start = gameStart(selectedDate, item.time);
        const locked =
            !!pred?.settled ||
            (!demoOn && (item.status !== "scheduled" || (start && Date.now() >= start.getTime()))) ||
            (demoOn && !hideResult);
        const onPick = async (value) => {
            if (locked) return;
            const side = sideOf(item, value);
            if (!item.gameId || !side) {
                setSelectedPredict({ ...selectedPredict, [predictKey]: value }); // 임시 경기
                return;
            }
            if (!uid) return Alert.alert("로그인이 필요해요", "로그인하면 예측이 저장되고 포인트를 받을 수 있어요.");
            try {
                await savePrediction({ league: lg, date: selectedDate, item, side, demo: demoOn });
            } catch (e) {
                Alert.alert(
                    "예측 저장 실패",
                    String(e?.code || "").includes("permission") ? "마감됐거나 이미 채점된 경기예요." : e?.message || ""
                );
            }
        };
        const stadium = stadiumOf(item);
        const hourly = hourlyOf(item, predictKey);
        const openWeather = () => {
            setWeatherMatch(item);
            setWeatherVisible(true);
        };

        const options = [
            { value: item.home, label: `${item.home} 승` },
            { value: "draw", label: "무승부" },
            { value: item.away, label: `${item.away} 승` },
        ];

        // 경기 종료 → 결과 카드 (점수 + MOM) — 시연 모드 기준일·이후는 아직 안 한 경기처럼
        if (!hideResult && item.status === "final" && item.score) {
            return (
                <FirestoreFinishedCard
                    item={item}
                    picked={picked}
                    pred={pred}
                    options={options}
                    navigation={navigation}
                    onWeather={openWeather}
                    league={lg}
                />
            );
        }
        // 취소
        if (item.status === "canceled") return <CanceledCard item={item} onWeather={openWeather} />;

        return (
            <View style={styles.card}>
                {/* 상단: 시간·구장 + 날씨 칩 + 전력분석 */}
                <View style={styles.topRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.timeText}>🕒 {item.time}</Text>
                        {(item.stadium || stadium) && (
                            <Text style={styles.stadiumText} numberOfLines={1}>
                                {item.stadium || stadium.name}
                            </Text>
                        )}
                    </View>

                    <WeatherChip stadium={stadium} hourly={hourly} onPress={openWeather} />

                    <TouchableOpacity
                        style={styles.analysisButton}
                        onPress={() => {
                            setSelectedMatch(item);
                            setModalVisible(true);
                        }}
                    >
                        <Text style={styles.analysisButtonText}>전력분석</Text>
                    </TouchableOpacity>
                </View>

                {/* 팀 vs 팀 */}
                <View style={styles.vsRow}>
                    <TeamBadge team={item.home} side="홈" />
                    <Text style={styles.vsText}>VS</Text>
                    <TeamBadge team={item.away} side="원정" />
                </View>

                {/* 예측 버튼 */}
                <View style={styles.buttonContainer}>
                    {options.map((opt) => {
                        const active = picked === opt.value;
                        return (
                            <TouchableOpacity
                                key={opt.value}
                                style={[styles.predictButton, active && styles.selected, locked && !active && styles.buttonLocked]}
                                activeOpacity={locked ? 1 : 0.8}
                                disabled={locked}
                                onPress={() => onPick(opt.value)}
                            >
                                <Text style={styles.buttonText}>{opt.label}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* 예측 상태 · 적중하면 받을 포인트 */}
                <Text style={styles.pickHint}>
                    {locked && !picked
                        ? "예측 마감"
                        : picked
                        ? `예측 완료 · 적중하면 +${expectedPoints(item, sideOf(item, picked))}P${locked ? "" : " (경기 전까지 바꿀 수 있어요)"}`
                        : "적중하면 +100P · 무승부 +300P · AI 열세 팀은 보너스"}
                </Text>

                {/* AI 코멘트 (ai_comment.py 로 만든 경기만) */}
                <AiBox item={item} />
            </View>
        );
    };

    const ListHeader = (
        <View>
            {/* 상단 바 */}
            <View style={styles.topBar}>
                <KboTitle />
            </View>

            {/* 아이콘 + 제목 */}
            <View style={styles.logoCircle}>
                <Text style={styles.logoEmoji}>⚾</Text>
            </View>
            <Text style={styles.screenTitle}>승부예측</Text>

            {/* 리그 선택: KBO 리그 / 퓨처스리그 */}
            <LeagueToggle style={{ marginTop: 20 }} />

            {/* 시연 모드 바 (프로필에서 켜고 끔) */}
            {demoOn && (
                <View style={styles.demoBar}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.demoTitle}>🎬 시연 모드</Text>
                        <Text style={styles.demoSub}>
                            기준일 {demoBase ? kboLabel(demoBase) : "-"} · 그날부터는 결과를 숨겨요
                        </Text>
                    </View>
                    {selectedDate && demoBase && selectedDate !== demoBase ? (
                        <TouchableOpacity style={styles.demoBtnGhost} onPress={() => setDemoDate(lg, selectedDate)}>
                            <Text style={styles.demoBtnGhostText}>이 날을 기준일로</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity style={styles.demoBtn} onPress={revealDemo} disabled={revealing}>
                            {revealing ? (
                                <ActivityIndicator color={COLORS.text} size="small" />
                            ) : (
                                <Text style={styles.demoBtnText}>결과 공개</Text>
                            )}
                        </TouchableOpacity>
                    )}
                </View>
            )}

            {/* 월 이동 (일정 화면과 같은 모양) */}
            {(
                <View style={styles.monthBar}>
                    <TouchableOpacity onPress={() => moveMonth(-1)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Text style={styles.monthBtn}>◀</Text>
                    </TouchableOpacity>
                    <Text style={styles.monthText}>
                        {kboMonth.year}년 {kboMonth.month + 1}월
                    </Text>
                    <TouchableOpacity onPress={() => moveMonth(1)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Text style={styles.monthBtn}>▶</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* 날짜 선택 */}
            <ScrollView
                ref={dateScroll}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.dateContainer, { paddingTop: 12 }]}
                onContentSizeChange={() => scrollChipsToEdge(false)}
            >
                {dates.map((date) => {
                    const active = selectedDate === date;
                    return (
                        <TouchableOpacity
                            key={date}
                            style={[
                                styles.dateButton,
                                active && styles.selectedDate,
                                demoOn && date === demoBase && styles.demoBaseDate,
                            ]}
                            onPress={() => setSelectedDate(date)}
                        >
                            <Text style={styles.dateText}>
                                {dateLabel(date)}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>

            {/* 자료 출처 (KBO 실제 데이터) */}
            {kboDates.length > 0 && (
                <Text style={styles.sourceNote}>자료 출처: KBO</Text>
            )}
        </View>
    );

    // 목록이 비었을 때: 불러오는 중 / 오류 / 경기 없음
    let emptyView = <Text style={styles.empty}>예정된 경기가 없습니다.</Text>;
    if (kboLoading) {
        emptyView = <ActivityIndicator color={COLORS.accent} style={{ marginTop: 40 }} />;
    } else if (kboError) {
        emptyView = (
            <TouchableOpacity onPress={kboReload} style={{ marginTop: 40 }}>
                <Text style={styles.empty}>경기 정보를 불러오지 못했어요. 눌러서 다시 시도</Text>
            </TouchableOpacity>
        );
    } else if (kboDates.length === 0) {
        // 데이터가 없는 달
        emptyView = (
            <View style={{ alignItems: "center" }}>
                <Text style={styles.empty}>이 달 경기 데이터가 아직 없어요</Text>
                <TouchableOpacity style={styles.latestButton} onPress={goLatest} activeOpacity={0.8}>
                    <Text style={styles.latestButtonText}>최근 경기로 돌아가기</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.safe} edges={["top"]}>
            <StatusBar barStyle="light-content" />

            <FlatList
                data={games}
                // gameId 가 없는 경기(예전에 올린 퓨처스 취소 경기 등)도 겹치지 않게 순서 번호로
                keyExtractor={(item, index) => item.gameId || `${selectedDate}-${index}`}
                renderItem={renderGameCard}
                extraData={[myPreds, demoOn, demoBase, uid]}
                ListHeaderComponent={ListHeader}
                ListEmptyComponent={emptyView}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.content}
            />

            {/* 전력 분석 팝업 */}
            <PowerAnalysisModal
                visible={modalVisible}
                onClose={() => setModalVisible(false)}
                analysis={
                    selectedMatch &&
                    teamStats &&
                    analyzeMatch(selectedMatch.home, selectedMatch.away, teamStats, h2h || {})
                }
                aiComment={selectedMatch ? aiCommentOf(selectedMatch) : ""}
            />

            {/* 경기장 날씨 바텀시트 */}
            <WeatherSheet
                visible={weatherVisible}
                onClose={() => setWeatherVisible(false)}
                match={weatherMatch}
                dateLabel={dateLabel(selectedDate)}
                stadium={stadiumOf(weatherMatch)}
                hourly={
                    weatherMatch &&
                    hourlyOf(weatherMatch, weatherMatch.gameId || `${selectedDate}-${weatherMatch.id}`)
                }
                info={weatherMatch?.weather}
                canceled={weatherMatch?.status === "canceled"}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.bg },
    content: { paddingHorizontal: 20, paddingBottom: 30 },

    // 상단 바
    topBar: {
        height: 36,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 12,
    },

    // 아이콘 + 제목
    logoCircle: {
        alignSelf: "center",
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: COLORS.card,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 24,
    },
    logoEmoji: { fontSize: 40 },
    screenTitle: {
        color: COLORS.text,
        fontSize: 24,
        fontWeight: "700",
        textAlign: "center",
        marginTop: 16,
    },

    // 월 이동 (ScheduleScreen 과 같음)
    monthBar: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        marginTop: 16,
    },
    monthBtn: { color: COLORS.subText, fontSize: 14, marginHorizontal: 16 },
    monthText: { color: COLORS.subText, fontSize: 14 },

    // 데이터 없는 달 → 최근 경기로
    latestButton: {
        height: 36,
        paddingHorizontal: 16,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: COLORS.accent,
        justifyContent: "center",
        marginTop: 14,
    },
    latestButtonText: { color: COLORS.accent, fontSize: 13, fontWeight: "700" },

    // 날짜 선택
    dateContainer: { paddingTop: 24, paddingBottom: 8 },
    dateButton: {
        height: 36,
        paddingHorizontal: 16,
        borderRadius: 18,
        backgroundColor: COLORS.chip,
        justifyContent: "center",
        alignItems: "center",
        marginRight: 8,
    },
    selectedDate: { backgroundColor: COLORS.accent },
    dateText: { color: COLORS.text, fontSize: 14, fontWeight: "700" },

    // 경기 카드
    card: {
        backgroundColor: COLORS.card,
        borderRadius: 16,
        padding: 18,
        marginTop: 16,
    },
    topRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    timeText: { color: COLORS.subText, fontSize: 13 },
    metaText: { color: COLORS.subText, fontSize: 12, marginTop: 8 }, // 아래 vsRow 의 marginTop 16 이 간격
    stadiumText: { color: COLORS.subText, fontSize: 11, marginTop: 3 },

    // 날씨 칩
    weatherChip: {
        flexDirection: "row",
        alignItems: "center",
        height: 28,
        paddingHorizontal: 10,
        borderRadius: 14,
        backgroundColor: COLORS.chip,
        borderWidth: 1,
        borderColor: COLORS.chip,
        marginRight: 6,
    },
    weatherChipRain: { borderColor: COLORS.accent },
    weatherChipText: { color: COLORS.text, fontSize: 12, fontWeight: "700", marginLeft: 4 },
    analysisButton: {
        height: 28,
        paddingHorizontal: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.accent,
        justifyContent: "center",
    },
    analysisButtonText: { color: COLORS.accent, fontSize: 12, fontWeight: "700" },

    // 팀 vs 팀
    vsRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-around",
        marginTop: 16,
        marginBottom: 20,
    },
    badge: { alignItems: "center", width: 90 },
    badgeCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: COLORS.chip,
        alignItems: "center",
        justifyContent: "center",
    },
    badgeName: { color: COLORS.text, fontSize: 17, fontWeight: "700", marginTop: 8 },
    badgeSide: { color: COLORS.subText, fontSize: 11, marginTop: 2 },
    vsText: { color: COLORS.accent, fontSize: 18, fontWeight: "700" },

    // 예측 버튼
    buttonContainer: { flexDirection: "row", marginHorizontal: -4, marginBottom: 16 },
    predictButton: {
        flex: 1,
        height: 44,
        borderRadius: 22,
        backgroundColor: COLORS.chip,
        alignItems: "center",
        justifyContent: "center",
        marginHorizontal: 4,
    },
    selected: { backgroundColor: COLORS.accent },
    futuresChip: {
        height: 26,
        paddingHorizontal: 10,
        borderRadius: 13,
        borderWidth: 1,
        borderColor: COLORS.accent,
        justifyContent: "center",
    },
    futuresChipText: { color: COLORS.accent, fontSize: 12, fontWeight: "700" },

    // 경기 종료 카드
    resultButton: { backgroundColor: COLORS.result },
    hitButton: { borderWidth: 2, borderColor: COLORS.accent }, // 적중: 결과 색 + 주황 테두리
    buttonTextDim: { color: COLORS.subText },
    finalChip: {
        height: 26,
        paddingHorizontal: 10,
        borderRadius: 13,
        backgroundColor: COLORS.chip,
        justifyContent: "center",
    },
    finalChipText: { color: COLORS.subText, fontSize: 12, fontWeight: "700" },
    statusBadge: {
        height: 26,
        paddingHorizontal: 10,
        borderRadius: 13,
        justifyContent: "center",
    },
    statusHit: { backgroundColor: COLORS.result },
    statusMiss: { backgroundColor: "#5A2E2E" },
    statusNone: { backgroundColor: COLORS.chip },
    statusText: { color: COLORS.text, fontSize: 12, fontWeight: "700" },
    scoreBox: { flexDirection: "row", alignItems: "center" },
    scoreNum: { color: COLORS.text, fontSize: 34, fontWeight: "800", width: 44, textAlign: "center" },
    scoreLose: { color: COLORS.subText },
    scoreColon: { color: COLORS.subText, fontSize: 26, fontWeight: "700", marginHorizontal: 2 },
    legendRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        marginTop: -6,
        marginBottom: 12,
    },
    legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
    legendText: { color: COLORS.subText, fontSize: 11 },
    ratingsLink: { alignSelf: "flex-end", marginTop: 10 },
    ratingsLinkText: { color: COLORS.accent, fontSize: 13, fontWeight: "700" },
    buttonText: { color: COLORS.text, fontSize: 14, fontWeight: "700" },

    // AI 코멘트
    // 승부예측 저장·포인트
    pickHint: { color: COLORS.subText, fontSize: 11, textAlign: "center", marginTop: -8, marginBottom: 12 },
    buttonLocked: { opacity: 0.45 },
    pointLine: { fontSize: 13, fontWeight: "700", textAlign: "center", marginBottom: 12 },
    // 시연 모드
    demoBar: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: COLORS.rowDirect,
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
        marginTop: 14,
    },
    demoTitle: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
    demoSub: { color: COLORS.subText, fontSize: 11, marginTop: 2 },
    demoBtn: { backgroundColor: COLORS.accent, borderRadius: 16, paddingHorizontal: 14, height: 32, justifyContent: "center", minWidth: 80, alignItems: "center" },
    demoBtnText: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
    demoBtnGhost: { borderColor: COLORS.accent, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, height: 32, justifyContent: "center" },
    demoBtnGhostText: { color: COLORS.accent, fontSize: 12, fontWeight: "700" },
    demoBaseDate: { borderWidth: 1.5, borderColor: COLORS.accent },

    aiBox: {
        backgroundColor: COLORS.rowDirect,
        borderRadius: 12,
        padding: 14,
    },
    aiHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 6,
    },
    aiTitle: { color: COLORS.accent, fontSize: 13, fontWeight: "700" },
    aiPickRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
    aiPickLabel: { color: COLORS.subText, fontSize: 12, marginRight: 8 },
    aiPickTeam: { color: COLORS.text, fontSize: 13, fontWeight: "700", marginLeft: 5 },
    aiPickVerdict: { fontSize: 12, fontWeight: "700", marginLeft: 8 },
    aiProb: { color: COLORS.subText, fontSize: 12, fontWeight: "700" },
    aiCaption: { color: COLORS.subText, fontSize: 10, marginTop: 6, textAlign: "right" },
    aiComment: { color: COLORS.text, fontSize: 13, lineHeight: 20 },
    aiHighlight: { color: COLORS.accent, fontWeight: "700" },
    aiLine: { flexDirection: "row", alignItems: "flex-start" },
    aiDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: COLORS.subText, marginTop: 8, marginRight: 8 },
    aiToggle: { flexDirection: "row", alignItems: "center", alignSelf: "flex-end", marginTop: 8, gap: 2 },
    aiToggleText: { color: COLORS.accent, fontSize: 12, fontWeight: "700" },

    empty: { color: COLORS.subText, textAlign: "center", marginTop: 40 },
    sourceNote: { color: COLORS.subText, fontSize: 11, textAlign: "right", marginTop: 4 },
    noBoxText: { color: COLORS.subText, fontSize: 12, textAlign: "right", marginTop: 10 },
    canceledNote: { color: COLORS.subText, fontSize: 13, textAlign: "center", marginTop: 8 },

});
