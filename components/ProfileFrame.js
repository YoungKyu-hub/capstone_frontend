// 프로필 사진(지금은 👤) + 상점에서 산 테두리
// <ProfileFrame frameId="frame_gold" size={88} />
import React from "react";
import { View, Text } from "react-native";
import { frameOf } from "../utils/shop";

const CARD = "#222232";

export default function ProfileFrame({ frameId, size = 88, emoji = "👤" }) {
    const frame = frameOf(frameId);
    const s = frame?.style;
    const emojiSize = Math.round(size * 0.45);

    // 테두리 없음: 원래 프로필 원 그대로
    if (!s) {
        return (
            <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: CARD, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: emojiSize }}>{emoji}</Text>
            </View>
        );
    }

    // 크기가 작으면(랭킹 목록 등) 선도 얇게
    const k = Math.max(0.5, Math.min(1, size / 88));
    const outerW = Math.max(1.5, s.width * k);
    const gap = Math.max(1, (s.gap || 0) * k);
    const inner = s.inner;
    const innerW = inner ? Math.max(1, inner.width * k) : 0;
    const photo = size - 2 * (outerW + gap + innerW);

    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: outerW,
                borderColor: s.color,
                borderStyle: s.dash || "solid",
                alignItems: "center",
                justifyContent: "center",
            }}
        >
            <View
                style={{
                    width: photo + innerW * 2,
                    height: photo + innerW * 2,
                    borderRadius: (photo + innerW * 2) / 2,
                    borderWidth: innerW,
                    borderColor: inner?.color || "transparent",
                    backgroundColor: CARD,
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                }}
            >
                <Text style={{ fontSize: emojiSize * (photo / size) }}>{emoji}</Text>
            </View>
        </View>
    );
}
