// 새 업적·월말 트로피 알림 팝업 — users/{uid}.newAwards (서버가 채점·확정 때 쌓음)
// 여러 개를 한 번에 받으면 한 팝업에 모아서. 확인을 누르면 서버 목록을 비움
import React, { useContext, useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { UserContext } from "../context/UserContext";
import { clearNewAwards } from "../utils/predictions";

const COLORS = {
    card: "#222232",
    chip: "#2C2C3E",
    text: "#FFFFFF",
    subText: "#C4C4C4",
    accent: "#E8826B",
    result: "#3BA98B",
};

export default function AwardPopup() {
    const { profile, awardHold } = useContext(UserContext);
    const [closing, setClosing] = useState(false);
    const awards = Array.isArray(profile?.newAwards) ? profile.newAwards : [];
    const visible = !awardHold && !closing && awards.length > 0;
    const bonus = awards.reduce((a, x) => a + (x.bonus || 0), 0);

    const close = async () => {
        setClosing(true);
        try {
            await clearNewAwards(profile?.uid);
        } catch (e) {
            console.warn("[awards] 비우기 실패", e?.message);
        } finally {
            setClosing(false);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Text style={styles.party}>🎉</Text>
                    <Text style={styles.title}>{awards.length > 1 ? `새 업적 ${awards.length}개!` : "새 업적을 받았어요!"}</Text>
                    <View style={styles.list}>
                        {awards.map((a, i) => (
                            <View key={`${a.id}-${i}`} style={styles.row}>
                                <View style={styles.icon}>
                                    <Text style={{ fontSize: 22 }}>{a.icon}</Text>
                                </View>
                                <Text style={styles.label} numberOfLines={2}>
                                    {a.label}
                                </Text>
                                {!!a.bonus && <Text style={styles.bonus}>+{a.bonus}P</Text>}
                            </View>
                        ))}
                    </View>
                    {bonus > 0 && <Text style={styles.note}>보너스 {bonus}P 가 내 포인트에 더해졌어요</Text>}
                    <TouchableOpacity style={styles.button} onPress={close} activeOpacity={0.85}>
                        <Text style={styles.buttonText}>확인</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 32 },
    card: { width: "100%", maxWidth: 340, backgroundColor: COLORS.card, borderRadius: 16, padding: 22, alignItems: "center" },
    party: { fontSize: 40 },
    title: { color: COLORS.text, fontSize: 18, fontWeight: "700", marginTop: 8 },
    list: { alignSelf: "stretch", marginTop: 16 },
    row: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.chip, borderRadius: 12, padding: 10, marginBottom: 8 },
    icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.card, alignItems: "center", justifyContent: "center", marginRight: 10 },
    label: { flex: 1, color: COLORS.text, fontSize: 14, fontWeight: "600" },
    bonus: { color: COLORS.result, fontSize: 14, fontWeight: "700", marginLeft: 8 },
    note: { color: COLORS.subText, fontSize: 12, marginTop: 4 },
    button: { alignSelf: "stretch", height: 44, borderRadius: 22, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center", marginTop: 16 },
    buttonText: { color: COLORS.text, fontSize: 15, fontWeight: "700" },
});
