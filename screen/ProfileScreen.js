import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Switch, ActivityIndicator, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import KboTitle from "../components/KboTitle";
import ProfileFrame from "../components/ProfileFrame";
import { useDemo } from "../context/DemoContext";
import {
  useMyUser,
  useMonthBoard,
  kstMonth,
  shiftMonth,
  monthText,
  MONTH_AWARDS,
  FINALIZE_DAY,
  ACHIEVEMENTS,
} from "../utils/predictions";

const FIRST_MONTH = "2026-03"; // 월간 랭킹 탭을 넘길 수 있는 가장 앞 달 (2026 시즌 개막)
const RULES_TEXT =
  "매달 1일부터 말일까지 승부예측으로 얻은 포인트로 순위를 매겨요. " +
  `최종 순위는 다음 달 ${FINALIZE_DAY}일에 공개돼요.\n\n` +
  "순위: 이번 달 포인트 → 적중 수 → 적중률 순, 모두 같으면 공동 순위예요.\n\n" +
  "적중 1회 이상인 1~3위에게 트로피와 보너스 포인트(500·300·200P)를 드려요. " +
  "보너스 포인트는 내 포인트에만 더해지고 다음 달 랭킹에는 들어가지 않아요.";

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
  rowMine: "#3A1E1E",
  result: "#3BA98B",
};


export default function ProfileScreen() {
  // 내 정보·통계·업적·트로피: Firestore users/{uid} (서버가 채점·월말 확정 때 갱신, 실시간)
  const user = useMyUser();
  const navigation = useNavigation();
  const { demo, setEnabled } = useDemo();

  // 월간 랭킹: leaderboard/month_YYYY-MM — 이번 달은 실시간, 지난달은 다음 달 3일에 확정 공개
  const curMonth = kstMonth(0);
  const prevMonth = kstMonth(-1);
  const [viewMonth, setViewMonth] = useState(curMonth);
  const [showRules, setShowRules] = useState(false);
  const board = useMonthBoard(viewMonth);
  const curBoard = useMonthBoard(curMonth);
  const prevBoard = useMonthBoard(prevMonth);

  const uid = user?.uid;
  const nickname = user ? user.nickname || "사용자" : "로딩중...";
  const point = user?.point ?? 0;
  const total = user?.totalPrediction || 0;
  const correct = user?.correctPrediction || 0;
  const rate = total ? Math.round((correct / total) * 100) : null;
  const monthPoints = user?.monthly?.[curMonth]?.points || 0;
  const curRank = uid ? curBoard.ranks?.[uid] : null;
  const prevRank = prevBoard.status === "final" ? prevBoard.ranks?.[uid] ?? null : null;
  const prevPending = prevBoard.status !== "final" && !!user?.monthly?.[prevMonth];
  const owned = new Set(user?.achievements || []);

  // 트로피: 받은 횟수 요약 + 최근 받은 순서
  const trophies = (Array.isArray(user?.trophies) ? user.trophies : []).filter((t) => t && t.place);
  const trophyCount = [1, 2, 3].map((p) => ({ place: p, n: trophies.filter((t) => t.place === p).length }));
  const trophyList = [...trophies].sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : a.place - b.place));

  // 보고 있는 달의 상태
  const isCurrent = viewMonth === curMonth;
  const isFinal = board.status === "final";
  let boardNote = null; // 순위표 대신 보여 줄 문구
  if (board.loading) boardNote = "loading";
  else if (isCurrent && !board.top.length) boardNote = "이번 달 랭킹이 아직 없어요. 승부예측에 참여해 보세요!";
  else if (!isCurrent && !isFinal) {
    boardNote = board.missing && viewMonth < prevMonth
      ? "이 달은 랭킹이 없어요"
      : `${monthText(viewMonth)} 랭킹은 ${monthText(shiftMonth(viewMonth, 1))} ${FINALIZE_DAY}일에 공개돼요`;
  } else if (isFinal && !board.top.length) boardNote = "이 달은 참여한 사람이 없었어요";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* 상단 바 */}
        <View style={styles.topBar}>
          <KboTitle />
        </View>

        {/* 프로필 */}
        {/* 상점에서 산 테두리 (users.equipped.frame) */}
        <View style={styles.logoCircle}>
          <ProfileFrame frameId={user?.equipped?.frame} size={88} />
        </View>
        <Text style={styles.name}>{nickname}</Text>
        {/* 포인트 + 상점 입구 */}
        <View style={styles.pointRow}>
          <View style={styles.pointPill}>
            <Text style={styles.pointText}>{point.toLocaleString()}P</Text>
          </View>
          <TouchableOpacity
            style={styles.shopBtn}
            onPress={() => navigation.navigate("Shop")}
            activeOpacity={0.8}
            accessibilityLabel="상점 열기"
          >
            <Text style={styles.shopBtnText}>상점 ›</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.recordText}>
          {total
            ? `이번 달 +${monthPoints.toLocaleString()}P · 예측 ${total}회 · 적중 ${correct}회 · 최고 ${user?.bestStreak || 0}연속`
            : "아직 채점된 예측이 없어요"}
        </Text>

        {/* 성공률 + 이번 달 순위 + 지난달 순위 */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{rate == null ? "-" : `${rate}%`}</Text>
            <Text style={styles.statTitle}>예측 성공률</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{curRank ? `${curRank}위` : "-"}</Text>
            <Text style={styles.statTitle}>이번 달 순위</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, prevPending && styles.statPending]}>
              {prevRank ? `${prevRank}위` : prevPending ? "집계 중" : "-"}
            </Text>
            <Text style={styles.statTitle}>{monthText(prevMonth)} 순위</Text>
          </View>
        </View>

        {/* 월간 랭킹 */}
        <View style={styles.sectionRow}>
          <Text style={[styles.sectionTitle, { marginTop: 0 }]}>월간 랭킹</Text>
          <TouchableOpacity
            onPress={() => setShowRules((v) => !v)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel="월간 랭킹 규칙 보기"
          >
            <Text style={[styles.infoBtn, showRules && { color: COLORS.accent }]}>ⓘ</Text>
          </TouchableOpacity>
        </View>
        {showRules && <Text style={styles.rulesBox}>{RULES_TEXT}</Text>}

        {/* 월 이동 (승부예측 화면과 같은 모양) */}
        <View style={styles.monthBar}>
          <TouchableOpacity
            onPress={() => viewMonth > FIRST_MONTH && setViewMonth(shiftMonth(viewMonth, -1))}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={[styles.monthBtn, viewMonth <= FIRST_MONTH && styles.monthBtnOff]}>◀</Text>
          </TouchableOpacity>
          <View style={{ alignItems: "center" }}>
            <Text style={styles.monthText}>
              {viewMonth.split("-")[0]}년 {monthText(viewMonth)}
            </Text>
            <Text style={[styles.monthBadge, isFinal && { color: COLORS.result }]}>
              {isCurrent ? "진행 중" : isFinal ? "확정" : "집계 중"}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => viewMonth < curMonth && setViewMonth(shiftMonth(viewMonth, 1))}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={[styles.monthBtn, viewMonth >= curMonth && styles.monthBtnOff]}>▶</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tableHeader}>
          <Text style={[styles.headCell, styles.colRank]}>#</Text>
          <Text style={[styles.headCell, styles.colName]}>닉네임</Text>
          <Text style={[styles.headCell, styles.colRate]}>적중률</Text>
          <Text style={[styles.headCell, styles.colScore]}>포인트</Text>
        </View>

        <ScrollView style={styles.rankContainer} nestedScrollEnabled={true}>
          {boardNote === "loading" && <ActivityIndicator color={COLORS.accent} style={{ marginVertical: 16 }} />}
          {boardNote && boardNote !== "loading" && <Text style={styles.emptyText}>{boardNote}</Text>}
          {!boardNote &&
            board.top.map((item) => {
              const mine = item.uid === uid;
              return (
                <View
                  key={item.uid}
                  style={[styles.rankRow, item.rank <= 3 && styles.rowTop, mine && styles.rowMine]}
                >
                  <Text style={[styles.cell, styles.colRank]}>{item.rank}</Text>
                  <Text style={[styles.cell, styles.colName]} numberOfLines={1}>
                    {isFinal && item.place ? `${MONTH_AWARDS[item.place].icon} ` : ""}
                    {item.nickname}
                    {mine && <Text style={styles.meTag}>  나</Text>}
                  </Text>
                  <Text style={[styles.rateText, styles.colRate]}>
                    {item.total ? `${Math.round((item.correct / item.total) * 100)}%` : "-"}
                  </Text>
                  <Text style={[styles.scoreText, styles.colScore]}>{(item.points || 0).toLocaleString()}</Text>
                </View>
              );
            })}
        </ScrollView>
        {!boardNote && !!board.total && (
          <Text style={styles.boardNote}>
            {board.total}명 참여
            {board.ranks?.[uid] && board.ranks[uid] > board.top.length ? ` · 내 순위 ${board.ranks[uid]}위` : ""}
          </Text>
        )}

        {/* 트로피 (월간 랭킹 1~3위) */}
        <Text style={styles.sectionTitle}>트로피</Text>
        {trophies.length === 0 ? (
          <Text style={styles.trophyEmpty}>월간 랭킹 1~3위에 오르면 트로피를 받아요</Text>
        ) : (
          <>
            <View style={styles.trophySummary}>
              {trophyCount
                .filter((t) => t.n > 0)
                .map((t) => (
                  <View key={t.place} style={styles.trophyChip}>
                    <Text style={styles.trophyChipText}>
                      {MONTH_AWARDS[t.place].icon} {MONTH_AWARDS[t.place].name} ×{t.n}
                    </Text>
                  </View>
                ))}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4 }}>
              {trophyList.map((t) => (
                <View key={t.id} style={styles.trophyCard}>
                  <Text style={{ fontSize: 26 }}>{t.icon}</Text>
                  <Text style={styles.trophyLabel} numberOfLines={2}>
                    {t.label}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </>
        )}

        {/* 업적 */}
        <Text style={styles.sectionTitle}>획득 업적</Text>
        <View style={styles.achieveGrid}>
          {ACHIEVEMENTS.map((a) => {
            const got = owned.has(a.id);
            return (
              <View key={a.id} style={[styles.achieveCard, !got && styles.achieveLocked]}>
                <View style={styles.achieveIcon}>
                  <Text style={{ fontSize: 20 }}>{got ? a.icon : "🔒"}</Text>
                </View>
                <Text style={styles.achieveText}>{a.label}</Text>
              </View>
            );
          })}
        </View>

        {/* 시연 모드 (발표용) */}
        <Text style={styles.sectionTitle}>설정</Text>
        <View style={styles.settingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.settingTitle}>🎬 시연 모드</Text>
            <Text style={styles.settingSub}>
              지난 날짜를 '오늘'처럼 예측하고 결과 공개로 포인트를 받아 봐요 (승부예측 화면 위에 표시)
            </Text>
          </View>
          <Switch
            value={demo.enabled}
            onValueChange={setEnabled}
            trackColor={{ false: COLORS.chip, true: COLORS.accent }}
            thumbColor={COLORS.text}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: 20, paddingBottom: 40 },

  // 상단 바
  topBar: {
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },

  // 프로필
  logoCircle: {
    alignSelf: "center",
    marginTop: 24,
  },
  logoEmoji: { fontSize: 40 },
  name: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 16,
  },
  pointRow: { flexDirection: "row", alignSelf: "center", alignItems: "center", marginTop: 10 },
  shopBtn: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    justifyContent: "center",
    marginLeft: 8,
  },
  shopBtnText: { color: COLORS.accent, fontSize: 13, fontWeight: "700" },
  pointPill: {
    height: 30,
    paddingHorizontal: 16,
    borderRadius: 15,
    backgroundColor: COLORS.accent,
    justifyContent: "center",
  },
  pointText: { color: COLORS.text, fontSize: 14, fontWeight: "700" },

  // 통계 카드
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 24,
  },
  statCard: {
    width: "31.5%",
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
  statValue: { color: COLORS.accent, fontSize: 20, fontWeight: "700" },
  statTitle: { color: COLORS.subText, fontSize: 12, marginTop: 6 },

  // 섹션 제목
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 28,
  },

  // 랭킹 표
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 12,
    marginTop: 8,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderColor: COLORS.divider,
  },
  headCell: { color: COLORS.subText, fontSize: 12 },
  rankContainer: { maxHeight: 300 },
  rankRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 46,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
  rowTop: { backgroundColor: COLORS.rowDirect },
  rowMine: { backgroundColor: COLORS.rowMine, borderWidth: 1, borderColor: COLORS.accent },
  cell: { color: COLORS.text, fontSize: 14 },
  scoreText: { color: COLORS.text, fontSize: 14, fontWeight: "700" },
  meTag: { color: COLORS.accent, fontSize: 12, fontWeight: "700" },
  colRank: { width: 32 },
  colName: { flex: 1 },
  colScore: { width: 64, textAlign: "right" },
  colRate: { width: 52, textAlign: "right" },
  rateText: { color: COLORS.subText, fontSize: 13 },
  emptyText: { color: COLORS.subText, fontSize: 13, textAlign: "center", marginVertical: 16 },
  boardNote: { color: COLORS.subText, fontSize: 11, textAlign: "right", marginTop: 4 },
  recordText: { color: COLORS.subText, fontSize: 12, textAlign: "center", marginTop: 8 },
  achieveLocked: { opacity: 0.45 },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
  },
  statPending: { fontSize: 16 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 28 },
  infoBtn: { color: COLORS.subText, fontSize: 18, paddingHorizontal: 4 },
  rulesBox: {
    color: COLORS.subText,
    fontSize: 12,
    lineHeight: 18,
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  monthBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingHorizontal: 8 },
  monthBtn: { color: COLORS.text, fontSize: 16, paddingHorizontal: 6 },
  monthBtnOff: { color: COLORS.chip },
  monthText: { color: COLORS.text, fontSize: 15, fontWeight: "700" },
  monthBadge: { color: COLORS.accent, fontSize: 11, marginTop: 2, fontWeight: "600" },
  trophyEmpty: { color: COLORS.subText, fontSize: 12, marginTop: 10 },
  trophySummary: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, marginBottom: 6 },
  trophyChip: { backgroundColor: COLORS.chip, borderRadius: 14, paddingHorizontal: 12, height: 28, justifyContent: "center", marginRight: 8, marginBottom: 6 },
  trophyChipText: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
  trophyCard: { width: 96, backgroundColor: COLORS.card, borderRadius: 12, padding: 10, marginRight: 8, alignItems: "center" },
  trophyLabel: { color: COLORS.text, fontSize: 11, textAlign: "center", marginTop: 6, lineHeight: 15 },
  settingTitle: { color: COLORS.text, fontSize: 14, fontWeight: "700" },
  settingSub: { color: COLORS.subText, fontSize: 11, marginTop: 4, marginRight: 8, lineHeight: 16 },

  // 업적
  achieveGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 12,
  },
  achieveCard: {
    width: "48.5%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  achieveIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.chip,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  achieveText: { color: COLORS.text, fontSize: 13, fontWeight: "600", flexShrink: 1 },
});
