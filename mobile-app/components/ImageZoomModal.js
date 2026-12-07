import React, { useEffect } from 'react';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    GestureHandlerRootView,
    GestureDetector,
    Gesture,
} from 'react-native-gesture-handler';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { WebView } from 'react-native-webview';

export default function ImageZoomModal({ visible, imageData, onClose }) {
    const insets = useSafeAreaInsets();
    const { width: winWidth, height: winHeight } = useWindowDimensions();

    const scale = useSharedValue(1);
    const savedScale = useSharedValue(1);
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    const savedTranslateX = useSharedValue(0);
    const savedTranslateY = useSharedValue(0);

    const resetZoom = () => {
        scale.value = withTiming(1);
        savedScale.value = 1;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
    };

    useEffect(() => {
        if (visible) {
            scale.value = 1;
            savedScale.value = 1;
            translateX.value = 0;
            translateY.value = 0;
            savedTranslateX.value = 0;
            savedTranslateY.value = 0;
        }
    }, [visible, imageData?.src, imageData?.svgHtml]);

    const pinchGesture = Gesture.Pinch()
        .onUpdate((e) => {
            const next = Math.min(5, Math.max(1, savedScale.value * e.scale));
            scale.value = next;
        })
        .onEnd(() => {
            savedScale.value = scale.value;
            if (scale.value <= 1.02) {
                scale.value = withTiming(1);
                savedScale.value = 1;
                translateX.value = withTiming(0);
                translateY.value = withTiming(0);
                savedTranslateX.value = 0;
                savedTranslateY.value = 0;
            }
        });

    const panGesture = Gesture.Pan()
        .minPointers(1)
        .maxPointers(2)
        .onUpdate((e) => {
            if (scale.value <= 1.02) return;
            const maxOffsetX = ((scale.value - 1) * winWidth) / 2;
            const maxOffsetY = ((scale.value - 1) * (winHeight * 0.75)) / 2;
            translateX.value = Math.min(maxOffsetX, Math.max(-maxOffsetX, savedTranslateX.value + e.translationX));
            translateY.value = Math.min(maxOffsetY, Math.max(-maxOffsetY, savedTranslateY.value + e.translationY));
        })
        .onEnd(() => {
            savedTranslateX.value = translateX.value;
            savedTranslateY.value = translateY.value;
        });

    const doubleTapGesture = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd(() => {
            if (scale.value > 1.2) {
                scale.value = withTiming(1);
                savedScale.value = 1;
                translateX.value = withTiming(0);
                translateY.value = withTiming(0);
                savedTranslateX.value = 0;
                savedTranslateY.value = 0;
            } else {
                scale.value = withTiming(2.5);
                savedScale.value = 2.5;
            }
        });

    const composedGesture = Gesture.Simultaneous(
        pinchGesture,
        Gesture.Race(doubleTapGesture, panGesture)
    );

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.value },
            { translateY: translateY.value },
            { scale: scale.value },
        ],
    }));

    const isSvg = Boolean(imageData?.svgHtml);
    const svgDoc = isSvg
        ? `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=5.0, user-scalable=yes" />
<style>
  html, body {
    margin: 0;
    padding: 12px;
    width: 100%;
    min-height: 100%;
    box-sizing: border-box;
    background: #020617;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .svg-card {
    background: #ffffff;
    border-radius: 14px;
    padding: 12px;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }
  svg {
    width: 100% !important;
    max-width: 100% !important;
    height: auto !important;
    display: block;
    box-sizing: content-box;
    border: none !important;
    padding: 0 !important;
    margin: 0 auto !important;
  }
</style>
</head>
<body>
  <div class="svg-card">${imageData.svgHtml}</div>
</body>
</html>`
        : '';

    return (
        <Modal
            visible={Boolean(visible && imageData)}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <StatusBar barStyle="light-content" backgroundColor="#020617" />
            <GestureHandlerRootView style={{ flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.96)' }}>
                {/* Top Bar */}
                <View
                    style={{
                        paddingTop: insets.top + 8,
                        paddingBottom: 10,
                        paddingHorizontal: 14,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        zIndex: 20,
                    }}
                >
                    <View style={{ flex: 1, marginRight: 10 }}>
                        <Text
                            numberOfLines={1}
                            style={{ color: '#e2e8f0', fontSize: 13.5, fontWeight: '700' }}
                        >
                            {imageData?.alt || 'Pinch or double-tap to zoom'}
                        </Text>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        {!isSvg && (
                            <TouchableOpacity
                                onPress={resetZoom}
                                style={{
                                    paddingHorizontal: 10,
                                    height: 34,
                                    borderRadius: 17,
                                    backgroundColor: 'rgba(255,255,255,0.12)',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>
                                    Reset
                                </Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            onPress={onClose}
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: 18,
                                backgroundColor: 'rgba(255,255,255,0.16)',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <Ionicons name="close" size={20} color="#ffffff" />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Zoomable Content */}
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                    {isSvg ? (
                        <WebView
                            originWhitelist={['*']}
                            source={{ html: svgDoc }}
                            style={{ width: winWidth, flex: 1, backgroundColor: '#020617' }}
                            scalesPageToFit={true}
                            builtInZoomControls={true}
                            displayZoomControls={false}
                        />
                    ) : imageData?.src ? (
                        <GestureDetector gesture={composedGesture}>
                            <Animated.View
                                style={[
                                    {
                                        width: winWidth,
                                        height: winHeight * 0.78,
                                        justifyContent: 'center',
                                        alignItems: 'center',
                                    },
                                    animatedStyle,
                                ]}
                            >
                                <View
                                    style={{
                                        backgroundColor: '#ffffff',
                                        borderRadius: 12,
                                        padding: 6,
                                        width: winWidth - 20,
                                        height: winHeight * 0.74,
                                        justifyContent: 'center',
                                        alignItems: 'center',
                                    }}
                                >
                                    <Image
                                        source={{ uri: imageData.src }}
                                        style={{ width: '100%', height: '100%' }}
                                        contentFit="contain"
                                        transition={150}
                                    />
                                </View>
                            </Animated.View>
                        </GestureDetector>
                    ) : null}
                </View>

                {/* Bottom Hint */}
                <View
                    style={{
                        paddingBottom: Math.max(insets.bottom, 12) + 6,
                        paddingTop: 6,
                        alignItems: 'center',
                    }}
                >
                    <Text style={{ color: '#94a3b8', fontSize: 11.5, fontWeight: '600' }}>
                        Pinch to zoom • Double-tap to toggle 2.5× • Drag to pan
                    </Text>
                </View>
            </GestureHandlerRootView>
        </Modal>
    );
}
