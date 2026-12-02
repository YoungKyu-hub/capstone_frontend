// 포인트 상점 — 프로필 테두리
// 프로필 화면 포인트 옆 '상점 ›' 버튼으로 들어옴 (App.js 스택 화면 "Shop")
import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, Pressable, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import ProfileFrame from "../components/ProfileFrame";
import { useMyUser } from "../utils/predictions";
import { FRAMES, buyItem, equipItem } from "../utils/shop";

// ===== 디자인 색상 (다른 화면과 동일) =====
const COLORS = {
    bg: "#181829",
    card: "#222232",
    chip: "#2C2C3E",
    text: "#FFFFFF",
    subText: "#C4C4C4",
    accent: "#E8826B",
    result: "#3BA98B",
    sheetBar: "#5A5A6E",
};

// 맨 앞 '기본' 카드 (테두리 해제용, 무료)
const NONE = { id: null, name: "기본", desc: "테두리 없이 깔끔하게", price: 0 };

export default function ShopScreen({ navigation }) {
    const user = useMyUser();
    const insets = useSafeAreaInsets();
    const [selected, setSelected] = useState(undefined); // 열려 있는 상품 (undefined = 시트 닫힘)
    const [busy, setBusy] = useState(false);

    const point = user?.point ?? 0;
    const owned = new Set(Array.isArray(user?.inventory) ? user.inventory : []);
    const equippedId = user?.equipped?.frame || null;
    const items = [NONE, ...FRAMES];

    const isOwned = (it) => it.id === null || owned.has(it.id);
    const isEquipped = (it) => (it.id || null) === equippedId;

    const close = () => !busy && setSelected(undefined);

    const onBuy = async (it) => {
        setBusy(true);
        try {
            await buyItem(it.id);
            setSelected(undefined);
            Alert.alert("구매 완료", `'${it.name}' 테두리를 장착했어요`);
        } catch (e) {
            Alert.alert("구매하지 못했어요", e.message);
        } finally {
            setBusy(false);
        }
    };

    const onEquip = async (it) => {
        setBusy(true);
        try {
            await equipItem(it.id);
            setSelected(undefined);
        } catch (e) {
            Alert.alert("장착하지 못했어요", e.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={["top"]}>
            {/* 상단: 뒤로가기 + 제목 */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="뒤로 가기">
                    <Text style={styles.back}>‹</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>상점</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                {/* 보유 포인트 */}
                <View style={styles.pointCard}>
                    <Text style={styles.pointLabel}>보유 포인트</Text>
                    {user ? (
                        <Text style={styles.pointValue}>{point.toLocaleString()}P</Text>
                    ) : (
                        <ActivityIndicator color={COLORS.accent} style={{ marginTop: 6 }} />
                    )}
                </View>

                {/* 내 프로필 미리보기 */}
                <View style={styles.previewRow}>
                    <ProfileFrame frameId={equippedId} size={56} />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                        <Text style={styles.previewName}>{user?.nickname || "사용자"}</Text>
                        <Text style={styles.previewSub}>
                            지금 장착: {equippedId ? FRAMES.find((f) => f.id === equippedId)?.name || "기본" : "기본"}
                        </Text>
                    </View>
                </View>

                {/* 카테고리 (지금은 하나) */}
                <View style={styles.chipRow}>
                    <View style={[styles.chip, styles.chipOn]}>
                        <Text style={styles.chipTextOn}>프로필 테두리</Text>
                    </View>
                </View>

                {/* 상품 목록 (2열) */}
                <View style={styles.grid}>
                    {items.map((it) => {
                        const own = isOwned(it);
                        const on = isEquipped(it);
                        const short = !own && point < it.price;
                        return (
                            <TouchableOpacity
                                key={it.id || "none"}
                                style={[styles.item, on && styles.itemOn]}
                                activeOpacity={0.8}
                                onPress={() => setSelected(it)}
                            >
                                <View style={[styles.itemPreview, short && { opacity: 0.45 }]}>
                                    <ProfileFrame frameId={it.id} size={64} />
                                </View>
                                <Text style={styles.itemName} numberOfLines={1}>
                                    {it.name}
                                </Text>
                                {on ? (
                                    <Text style={[styles.itemTag, { color: COLORS.result }]}>장착 중</Text>
                                ) : own ? (
                                    <Text style={[styles.itemTag, { color: COLORS.subText }]}>보유</Text>
                                ) : (
                                    <Text style={[styles.itemTag, short && { color: COLORS.subText }]}>
                                        {it.price.toLocaleString()}P
                                    </Text>
                                )}
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <Text style={styles.note}>포인트는 승부예측을 맞히면 쌓여요. 산 테두리는 언제든 바꿔 낄 수 있어요.</Text>
            </ScrollView>

            {/* 구매·장착 바텀시트 */}
            <Modal visible={selected !== undefined} transparent animationType="slide" onRequestClose={close}>
                <Pressable style={styles.backdrop} onPress={close} />
                {selected !== undefined && (
                    <Sheet
                        item={selected}
                        point={point}
                        own={isOwned(selected)}
                        on={isEquipped(selected)}
                        busy={busy}
                        bottom={insets.bottom}
                        onBuy={() => onBuy(selected)}
                        onEquip={() => onEquip(selected)}
                    />
                )}
            </Modal>
        </SafeAreaView>
    );
}

function Sheet({ item, point, own, on, busy, bottom, onBuy, onEquip }) {
    const after = point - item.price;
    const short = !own && after < 0;

    let button;
    if (on) button = { text: "장착 중", onPress: null, off: true };
    else if (own) button = { text: item.id ? "장착하기" : "테두리 빼기", onPress: onEquip };
    else if (short) button = { text: `${(-after).toLocaleString()}P 부족해요`, onPress: null, off: true };
    else button = { text: `${item.price.toLocaleString()}P로 구매하기`, onPress: onBuy };

    return (
        <View style={[styles.sheet, { paddingBottom: 20 + bottom }]}>
            <View style={styles.sheetBar} />
            <View style={{ alignItems: "center", marginTop: 8 }}>
                <ProfileFrame frameId={item.id} size={104} />
            </View>
            <Text style={styles.sheetName}>{item.name}</Text>
            <Text style={styles.sheetDesc}>{item.desc}</Text>

            {!own && (
                <View style={styles.sheetTable}>
                    <View style={styles.sheetRow}>
                        <Text style={styles.sheetKey}>가격</Text>
                        <Text style={styles.sheetVal}>{item.price.toLocaleString()}P</Text>
                    </View>
                    <View style={styles.sheetRow}>
                        <Text style={styles.sheetKey}>구매 후 잔액</Text>
                        <Text style={[styles.sheetVal, { color: short ? COLORS.subText : COLORS.accent }]}>
                            {short ? "-" : `${after.toLocaleString()}P`}
                        </Text>
                    </View>
                </View>
            )}

            <TouchableOpacity
                style={[styles.sheetBtn, button.off && styles.sheetBtnOff]}
                disabled={!button.onPress || busy}
                onPress={button.onPress}
                activeOpacity={0.85}
            >
                {busy ? <ActivityIndicator color={COLORS.text} /> : <Text style={styles.sheetBtnText}>{button.text}</Text>}
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.bg },
    header: { height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
    back: { color: COLORS.text, fontSize: 30, lineHeight: 32, width: 24 },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: "700" },
    content: { paddingHorizontal: 20, paddingBottom: 40 },

    pointCard: { backgroundColor: COLORS.card, borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 4 },
    pointLabel: { color: COLORS.subText, fontSize: 12 },
    pointValue: { color: COLORS.accent, fontSize: 26, fontWeight: "700", marginTop: 4 },

    previewRow: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.card, borderRadius: 14, padding: 12, marginTop: 10 },
    previewName: { color: COLORS.text, fontSize: 15, fontWeight: "700" },
    previewSub: { color: COLORS.subText, fontSize: 12, marginTop: 3 },

    chipRow: { flexDirection: "row", marginTop: 20, marginBottom: 12 },
    chip: { height: 30, borderRadius: 15, paddingHorizontal: 14, justifyContent: "center", backgroundColor: COLORS.chip, marginRight: 8 },
    chipOn: { backgroundColor: COLORS.accent },
    chipTextOn: { color: COLORS.text, fontSize: 13, fontWeight: "700" },

    grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
    item: { width: "48.5%", backgroundColor: COLORS.card, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginBottom: 10, borderWidth: 1, borderColor: "transparent" },
    itemOn: { borderColor: COLORS.result },
    itemPreview: { height: 70, justifyContent: "center" },
    itemName: { color: COLORS.text, fontSize: 13, fontWeight: "700", marginTop: 8 },
    itemTag: { color: COLORS.accent, fontSize: 13, fontWeight: "700", marginTop: 3 },
    note: { color: COLORS.subText, fontSize: 11, textAlign: "center", marginTop: 8 },

    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
    sheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10 },
    sheetBar: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.sheetBar },
    sheetName: { color: COLORS.text, fontSize: 18, fontWeight: "700", textAlign: "center", marginTop: 14 },
    sheetDesc: { color: COLORS.subText, fontSize: 13, textAlign: "center", marginTop: 6 },
    sheetTable: { borderTopWidth: 1, borderColor: COLORS.chip, marginTop: 16, paddingTop: 12 },
    sheetRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
    sheetKey: { color: COLORS.subText, fontSize: 13 },
    sheetVal: { color: COLORS.text, fontSize: 14, fontWeight: "700" },
    sheetBtn: { height: 48, borderRadius: 24, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center", marginTop: 12 },
    sheetBtnOff: { backgroundColor: COLORS.chip },
    sheetBtnText: { color: COLORS.text, fontSize: 15, fontWeight: "700" },
});
