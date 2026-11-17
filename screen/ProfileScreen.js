import React from "react";
import { View, Text, StyleSheet, ScrollView, Switch, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import KboTitle from "../components/KboTitle";
import { useDemo } from "../context/DemoContext";
import { useMyUser, useLeaderboard, ACHIEVEMENTS } from "../utils/predictions";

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
};


export default function ProfileScreen() {
  // 내 정보·통계·업적·순위: Firestore users/{uid} (서버가 승부예측 채점 후 갱신, 실시간)
  const user = useMyUser();
  // 전체 랭킹: 서버가 만든 leaderboard/users (상위 50명)
  const board = useLeaderboard();
  const { demo, setEnabled } = useDemo();

  const nickname = user ? user.nickname || "사용자" : "로딩중...";
  const point = user?.point ?? 0;
  const total = user?.totalPrediction || 0;
  const correct = user?.correctPrediction || 0;
  const rate = total ? Math.round((correct / total) * 100) : null;
  const myRank = user?.rank ?? null;
  const owned = new Set(user?.achievements || []);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* 상단 바 */}
        <View style={styles.topBar}>
          <KboTitle />
        </View>

        {/* 프로필 */}
        <View style={styles.logoCircle}>
          <Text style={styles.logoEmoji}>👤</Text>
        </View>
        <Text style={styles.name}>{nickname}</Text>
        <View style={styles.pointPill}>
          <Text style={styles.pointText}>{point.toLocaleString()}P</Text>
        </View>
        <Text style={styles.recordText}>
          {total ? `예측 ${total}회 · 적중 ${correct}회 · 지금 ${user?.streak || 0}연속 적중` : "아직 채점된 예측이 없어요"}
        </Text>

        {/* 성공률 + 연속적중 + 순위 */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{rate == null ? "-" : `${rate}%`}</Text>
            <Text style={styles.statTitle}>예측 성공률</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{user?.bestStreak || 0}회</Text>
            <Text style={styles.statTitle}>최고 연속 적중</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{myRank ? `${myRank}위` : "-"}</Text>
            <Text style={styles.statTitle}>현재 순위</Text>
          </View>
        </View>

        {/* 랭킹 */}
        <Text style={styles.sectionTitle}>유저 랭킹</Text>
        <View style={styles.tableHeader}>
          <Text style={[styles.headCell, styles.colRank]}>#</Text>
          <Text style={[styles.headCell, styles.colName]}>닉네임</Text>
          <Text style={[styles.headCell, styles.colRate]}>적중률</Text>
          <Text style={[styles.headCell, styles.colScore]}>포인트</Text>
        </View>

        <ScrollView style={styles.rankContainer} nestedScrollEnabled={true}>
          {board.loading && <ActivityIndicator color={COLORS.accent} style={{ marginVertical: 16 }} />}
          {!board.loading && board.top.length === 0 && (
            <Text style={styles.emptyText}>아직 랭킹이 없어요. 승부예측에 참여해 보세요!</Text>
          )}
          {board.top.map((item) => {
            const mine = item.uid === user?.uid;
            return (
              <View
                key={item.uid}
                style={[
                  styles.rankRow,
                  item.rank <= 3 && styles.rowTop,
                  mine && styles.rowMine,
                ]}
              >
                <Text style={[styles.cell, styles.colRank]}>{item.rank}</Text>
                <Text style={[styles.cell, styles.colName]} numberOfLines={1}>
                  {item.nickname}
                  {mine && <Text style={styles.meTag}>  나</Text>}
                </Text>
                <Text style={[styles.rateText, styles.colRate]}>
                  {item.total ? `${Math.round((item.correct / item.total) * 100)}%` : "-"}
                </Text>
                <Text style={[styles.scoreText, styles.colScore]}>{item.point.toLocaleString()}</Text>
              </View>
            );
          })}
        </ScrollView>
        {!!board.total && (
          <Text style={styles.boardNote}>
            전체 {board.total}명{myRank && myRank > board.top.length ? ` · 내 순위 ${myRank}위` : ""}
          </Text>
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
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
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
  pointPill: {
    alignSelf: "center",
    height: 30,
    paddingHorizontal: 16,
    borderRadius: 15,
    backgroundColor: COLORS.accent,
    justifyContent: "center",
    marginTop: 10,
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
