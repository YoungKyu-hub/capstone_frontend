import React from "react";
import { View, Text, Modal, TouchableOpacity, ScrollView, StyleSheet } from "react-native";
import TeamLogo from "./TeamLogo";

const COLORS = {
    bg: "#181829",
    card: "#222232",
    chip: "#2C2C3E",
    text: "#FFFFFF",
    subText: "#C4C4C4",
    accent: "#E8826B",
    navy: "#1E2A4A",
    awayBar: "#4A6FA5",
    line: "#2F3B5C",
};

// 숫자 모양
const rate3 = (v) => v.toFixed(3).replace(/^0/, ""); // 0.3 → .300
const one = (v) => v.toFixed(1); // 9.04 → 9.0
const pct1 = (v) => `${(v * 100).toFixed(1)}%`; // 0.4348 → 43.5%

/**
 * 전력 분석 팝업
 * 가중치 기반 분석 + ELO Rating 결과(utils/powerAnalysis.js)를 보여준다.
 * @param analysis analyzeMatch() 결과
 * @param aiComment AI 분석 의견 (나중에 OpenAI 결과로 교체)
 */
export default function PowerAnalysisModal({ visible, onClose, analysis, aiComment }) {
    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={styles.container}>
                    <ScrollView showsVerticalScrollIndicator={false}>
                        <Text style={styles.title}>전력 분석</Text>

                        {analysis ? <Content analysis={analysis} aiComment={aiComment} /> : (
                            <Text style={styles.empty}>분석할 데이터가 없습니다.</Text>
                        )}

                        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                            <Text style={styles.closeButtonText}>닫기</Text>
                        </TouchableOpacity>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

function Content({ analysis, aiComment }) {
    const { home, away, homeWinProb, awayWinProb, rows } = analysis;
    const homeFavored = homeWinProb >= awayWinProb;

    return (
        <>
            {/* 팀 + 예상 승률 */}
            <View style={styles.vsRow}>
                <TeamSide team={home.team} side="홈" prob={homeWinProb} strong={homeFavored} />
                <Text style={styles.vsText}>VS</Text>
                <TeamSide team={away.team} side="원정" prob={awayWinProb} strong={!homeFavored} />
            </View>

            {/* 예상 승률 막대 */}
            <View style={styles.probBar}>
                <View style={{ flex: homeWinProb, backgroundColor: COLORS.accent }} />
                <View style={{ flex: awayWinProb, backgroundColor: COLORS.awayBar }} />
            </View>
            <Text style={styles.caption}>예상 승률 · 가중치 분석 50% + ELO 50%</Text>

            {/* 계산 과정 ①②③ */}
            {analysis.calc && <CalcSteps calc={analysis.calc} home={home.team} away={away.team} />}

            {/* 항목별 실제 기록 */}
            <Text style={styles.sectionTitle}>항목별 기록</Text>
            <View style={styles.table}>
                {rows.map((row, i) => (
                    <View key={row.label} style={[styles.row, i > 0 && styles.rowBorder]}>
                        <Text style={[styles.cell, row.better === "home" && styles.better]}>{row.home}</Text>
                        <View style={styles.rowLabelBox}>
                            <Text style={styles.rowLabel}>{row.label}</Text>
                            <Text style={styles.rowWeight}>
                                {row.weight != null ? `가중치 ${Math.round(row.weight * 100)}%` : "레이팅"}
                            </Text>
                        </View>
                        <Text style={[styles.cell, row.better === "away" && styles.better]}>{row.away}</Text>
                    </View>
                ))}
            </View>

            {/* AI 분석 */}
            <View style={styles.aiBox}>
                <Text style={styles.aiTitle}>AI 분석 의견</Text>
                <Text style={styles.aiText}>
                    {aiComment || "AI 분석은 준비 중입니다."}
                </Text>
            </View>
        </>
    );
}

// ① 가중치 점수 → ② ELO 예상 승률 → ③ 최종 예상 승률
function CalcSteps({ calc, home, away }) {
    const { items, homeScore, awayScore, weightedProb, homeElo, awayElo, homeAdvantage, eloProb, blend, finalProb } = calc;
    const homeAdj = homeElo + homeAdvantage;
    const finalHome = Math.round(finalProb * 100);

    return (
        <>
            <Text style={styles.sectionTitle}>계산 과정</Text>

            {/* ① 가중치 점수 */}
            <View style={styles.stepBox}>
                <StepHead n="1" title="가중치 점수" sub="100점 만점" />
                <View style={styles.calcRow}>
                    <Text style={[styles.calcLabel, styles.calcHead]}>항목 (가중치)</Text>
                    <Text style={[styles.calcCell, styles.calcHead]}>{home}</Text>
                    <Text style={[styles.calcCell, styles.calcHead]}>{away}</Text>
                </View>
                {items.map((it) => (
                    <View key={it.key} style={styles.calcRow}>
                        <Text style={styles.calcLabel}>
                            {it.label} ×{Math.round(it.weight * 100)}
                        </Text>
                        <Text style={styles.calcCell}>
                            {rate3(it.home)} → {one(it.weight * it.home * 100)}
                        </Text>
                        <Text style={styles.calcCell}>
                            {rate3(it.away)} → {one(it.weight * it.away * 100)}
                        </Text>
                    </View>
                ))}
                <View style={[styles.calcRow, styles.calcTotal]}>
                    <Text style={[styles.calcLabel, styles.calcStrong]}>전력 점수 합계</Text>
                    <Text style={[styles.calcCell, styles.calcStrong, homeScore >= awayScore && styles.better]}>{one(homeScore)}</Text>
                    <Text style={[styles.calcCell, styles.calcStrong, awayScore > homeScore && styles.better]}>{one(awayScore)}</Text>
                </View>
                <Text style={styles.formula}>
                    가중치 승률 {one(homeScore)} ÷ ({one(homeScore)} + {one(awayScore)}) = {pct1(weightedProb)} : {pct1(1 - weightedProb)}
                </Text>
            </View>

            {/* ② ELO 예상 승률 */}
            <View style={styles.stepBox}>
                <StepHead n="2" title="ELO 예상 승률" />
                <Text style={styles.formulaLeft}>
                    {home} {homeElo} + 홈 {homeAdvantage} = {homeAdj}  vs  {away} {awayElo}
                </Text>
                <Text style={styles.formulaLeft}>
                    1 ÷ (1 + 10^(({awayElo} − {homeAdj}) ÷ 400)) = {pct1(eloProb)} : {pct1(1 - eloProb)}
                </Text>
            </View>

            {/* ③ 최종 예상 승률 */}
            <View style={[styles.stepBox, styles.stepFinal]}>
                <StepHead n="3" title="최종 예상 승률" />
                <Text style={styles.formulaLeft}>
                    {pct1(weightedProb)} × {blend.weighted} + {pct1(eloProb)} × {blend.elo} = {pct1(finalProb)}
                </Text>
                <Text style={styles.finalLine}>
                    {home} {finalHome}% : {100 - finalHome}% {away}
                </Text>
            </View>
        </>
    );
}

function StepHead({ n, title, sub }) {
    return (
        <View style={styles.stepHead}>
            <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{n}</Text>
            </View>
            <Text style={styles.stepTitle}>{title}</Text>
            {sub ? <Text style={styles.stepSub}>{sub}</Text> : null}
        </View>
    );
}

function TeamSide({ team, side, prob, strong }) {
    return (
        <View style={styles.teamSide}>
            <View style={styles.logoCircle}>
                <TeamLogo team={team} size={40} />
            </View>
            <Text style={styles.teamName}>{team}</Text>
            <Text style={styles.teamSideText}>{side}</Text>
            <Text style={[styles.prob, strong && { color: COLORS.accent }]}>{prob}%</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.7)",
        justifyContent: "center",
        alignItems: "center",
    },
    container: {
        width: "90%",
        maxHeight: "85%",
        backgroundColor: COLORS.bg,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: COLORS.chip,
        padding: 20,
    },
    title: { color: COLORS.text, fontSize: 20, fontWeight: "700", textAlign: "center" },
    empty: { color: COLORS.subText, textAlign: "center", marginVertical: 30 },

    // 팀 + 승률
    vsRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-around",
        marginTop: 18,
    },
    teamSide: { alignItems: "center", width: 96 },
    logoCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: COLORS.chip,
        alignItems: "center",
        justifyContent: "center",
    },
    teamName: { color: COLORS.text, fontSize: 16, fontWeight: "700", marginTop: 6 },
    teamSideText: { color: COLORS.subText, fontSize: 11, marginTop: 2 },
    prob: { color: COLORS.text, fontSize: 26, fontWeight: "800", marginTop: 6 },
    vsText: { color: COLORS.accent, fontSize: 18, fontWeight: "700" },

    probBar: {
        flexDirection: "row",
        height: 10,
        borderRadius: 5,
        overflow: "hidden",
        marginTop: 14,
    },
    caption: { color: COLORS.subText, fontSize: 11, textAlign: "center", marginTop: 6 },


    // 계산 과정
    sectionTitle: { color: COLORS.text, fontSize: 14, fontWeight: "700", marginTop: 18, marginBottom: 2 },
    stepBox: { backgroundColor: COLORS.navy, borderRadius: 12, padding: 12, marginTop: 8 },
    stepFinal: { borderWidth: 1, borderColor: COLORS.accent },
    stepHead: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
    stepNum: {
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: COLORS.accent,
        alignItems: "center",
        justifyContent: "center",
        marginRight: 8,
    },
    stepNumText: { color: COLORS.text, fontSize: 11, fontWeight: "800" },
    stepTitle: { color: COLORS.text, fontSize: 13, fontWeight: "700", flex: 1 },
    stepSub: { color: COLORS.subText, fontSize: 10 },
    calcRow: { flexDirection: "row", alignItems: "center", paddingVertical: 4 },
    calcTotal: { borderTopWidth: 1, borderTopColor: COLORS.line, marginTop: 4, paddingTop: 7 },
    calcLabel: { width: 96, color: COLORS.subText, fontSize: 11 },
    calcCell: { flex: 1, color: COLORS.text, fontSize: 11, textAlign: "center" },
    calcHead: { color: COLORS.subText, fontSize: 10 },
    calcStrong: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
    formula: { color: COLORS.subText, fontSize: 11, textAlign: "center", marginTop: 8 },
    formulaLeft: { color: COLORS.subText, fontSize: 11, lineHeight: 18 },
    finalLine: { color: COLORS.accent, fontSize: 14, fontWeight: "800", marginTop: 4 },

    // 비교표
    table: { backgroundColor: COLORS.card, borderRadius: 12, marginTop: 12, paddingHorizontal: 12 },
    row: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
    rowBorder: { borderTopWidth: 1, borderTopColor: COLORS.chip },
    cell: { flex: 1, color: COLORS.subText, fontSize: 13, textAlign: "center" },
    rowLabelBox: { width: 96, alignItems: "center" },
    rowLabel: { color: COLORS.text, fontSize: 13, fontWeight: "700" },
    rowWeight: { color: COLORS.subText, fontSize: 10, marginTop: 2 },
    better: { color: COLORS.accent, fontWeight: "700" },

    // AI
    aiBox: { backgroundColor: COLORS.navy, borderRadius: 12, padding: 14, marginTop: 12 },
    aiTitle: { color: COLORS.accent, fontSize: 13, fontWeight: "700", marginBottom: 6 },
    aiText: { color: COLORS.text, fontSize: 13, lineHeight: 20 },

    closeButton: {
        marginTop: 16,
        height: 46,
        borderRadius: 23,
        backgroundColor: COLORS.accent,
        alignItems: "center",
        justifyContent: "center",
    },
    closeButtonText: { color: COLORS.text, fontWeight: "700", fontSize: 15 },
});
