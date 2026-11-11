import React, { useState, useRef, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react';
import { View, Platform } from 'react-native';
import PagerView from 'react-native-pager-view';

const PagerSlot = React.memo(
    ({ item, index, isMounted, deferWebView, renderPage }) => {
        return (
            <View style={{ flex: 1 }} collapsable={false}>
                {isMounted ? renderPage({ item, index, deferWebView }) : null}
            </View>
        );
    },
    (prev, next) => {
        if (!prev.isMounted && !next.isMounted) return true;
        return (
            prev.isMounted === next.isMounted &&
            prev.deferWebView === next.deferWebView &&
            prev.item === next.item &&
            prev.index === next.index &&
            prev.renderPage === next.renderPage
        );
    }
);

/**
 * Native page-by-page MCQ switcher backed by ViewPager2 (Android) / UIPageViewController (iOS).
 * Guarantees strict 1-page swipe snapping, zero cumulative horizontal offset drift,
 * and a tightly bounded live WebView window (prev/current/next only) for 200+ MCQ exams.
 */
const QuestionPager = forwardRef(({
    data = [],
    keyExtractor,
    currentIndex = 0,
    onIndexChange,
    scrollEnabled = true,
    pagerKey = 'pager',
    renderPage,
    onProgrammaticNavigate,
    style,
}, ref) => {
    const pagerRef = useRef(null);
    const maxIndex = Math.max(0, data.length - 1);
    const clampedInitial = Math.max(0, Math.min(maxIndex, currentIndex));

    const [windowCenter, setWindowCenter] = useState(clampedInitial);
    const windowCenterRef = useRef(clampedInitial);
    const targetPageRef = useRef(clampedInitial);
    const currentIndexRef = useRef(clampedInitial);
    currentIndexRef.current = clampedInitial;
    const initialPageRef = useRef(clampedInitial);
    const hasSettledMountRef = useRef(false);
    const scrollStateRef = useRef('idle');
    const settleTimerRef = useRef(null);
    const programmaticTargetRef = useRef(null);

    useEffect(() => {
        currentIndexRef.current = currentIndex;
    }, [currentIndex]);

    useEffect(() => {
        windowCenterRef.current = windowCenter;
    }, [windowCenter]);

    const clearSettleTimer = useCallback(() => {
        if (settleTimerRef.current) {
            clearTimeout(settleTimerRef.current);
            settleTimerRef.current = null;
        }
    }, []);

    const scheduleWindowCenterSync = useCallback((targetIdx, immediate = false) => {
        clearSettleTimer();
        if (immediate) {
            windowCenterRef.current = targetIdx;
            setWindowCenter(targetIdx);
            return;
        }
        settleTimerRef.current = setTimeout(() => {
            settleTimerRef.current = null;
            const resolved = Math.max(0, Math.min(Math.max(0, data.length - 1), targetPageRef.current));
            if (windowCenterRef.current !== resolved) {
                windowCenterRef.current = resolved;
                setWindowCenter(resolved);
            }
        }, 220);
    }, [clearSettleTimer, data.length]);

    // Reset internal refs cleanly whenever the pager remounts via pagerKey (e.g. filter change)
    useEffect(() => {
        const nextMax = Math.max(0, data.length - 1);
        const clamped = Math.max(0, Math.min(nextMax, currentIndexRef.current));
        initialPageRef.current = clamped;
        targetPageRef.current = clamped;
        windowCenterRef.current = clamped;
        hasSettledMountRef.current = false;
        scrollStateRef.current = 'idle';
        programmaticTargetRef.current = null;
        clearSettleTimer();
        setWindowCenter(clamped);

        const mountTimer = setTimeout(() => {
            hasSettledMountRef.current = true;
        }, 180);

        return () => {
            clearTimeout(mountTimer);
            clearSettleTimer();
        };
    }, [pagerKey]);

    const goToPage = useCallback((requestedIndex, animated = true) => {
        if (!data || data.length === 0) return;
        const limitMax = Math.max(0, data.length - 1);
        const clamped = Math.max(0, Math.min(limitMax, requestedIndex));
        const jumpDistance = Math.abs(clamped - windowCenterRef.current);

        targetPageRef.current = clamped;
        programmaticTargetRef.current = {
            index: clamped,
            expiresAt: Date.now() + 450,
        };

        if (onProgrammaticNavigate) {
            onProgrammaticNavigate(clamped);
        }

        if (clamped !== currentIndexRef.current && onIndexChange) {
            onIndexChange(clamped);
        }

        const shouldHydrateImmediately = !animated || jumpDistance > 2 || Platform.OS === 'web';
        scheduleWindowCenterSync(clamped, shouldHydrateImmediately);

        if (Platform.OS !== 'web' && pagerRef.current) {
            if (animated && jumpDistance <= 2) {
                pagerRef.current.setPage(clamped);
            } else {
                pagerRef.current.setPageWithoutAnimation(clamped);
            }
        }
    }, [data.length, onIndexChange, onProgrammaticNavigate, scheduleWindowCenterSync]);

    const stepPage = useCallback((delta) => {
        const base = targetPageRef.current;
        goToPage(base + delta, true);
    }, [goToPage]);

    const setScrollEnabledImperative = useCallback((enabled) => {
        if (Platform.OS !== 'web') {
            pagerRef.current?.setScrollEnabled?.(enabled);
        }
    }, []);

    useImperativeHandle(ref, () => ({
        goToPage,
        stepPage,
        setScrollEnabledImperative,
    }), [goToPage, stepPage, setScrollEnabledImperative]);

    const handlePageScrollStateChanged = useCallback((e) => {
        const state = e.nativeEvent?.pageScrollState;
        scrollStateRef.current = state;

        if (state === 'dragging') {
            programmaticTargetRef.current = null;
        } else if (state === 'idle') {
            programmaticTargetRef.current = null;
            clearSettleTimer();
            const settled = Math.max(0, Math.min(Math.max(0, data.length - 1), targetPageRef.current));
            if (windowCenterRef.current !== settled) {
                windowCenterRef.current = settled;
                setWindowCenter(settled);
            }
        }
    }, [clearSettleTimer, data.length]);

    const handlePageSelected = useCallback((e) => {
        const pos = e.nativeEvent?.position;
        if (typeof pos !== 'number' || pos < 0 || pos >= data.length) return;

        // Guard against an initial Android ViewPager2 mount event emitting 0 before initialPage > 0 applies
        if (
            !hasSettledMountRef.current &&
            initialPageRef.current > 0 &&
            pos === 0 &&
            programmaticTargetRef.current?.index !== 0 &&
            scrollStateRef.current !== 'dragging'
        ) {
            return;
        }
        if (hasSettledMountRef.current || pos === initialPageRef.current || scrollStateRef.current === 'dragging') {
            hasSettledMountRef.current = true;
        }

        // Ignore stale in-flight page events when user already tapped further ahead programmatically
        const progTarget = programmaticTargetRef.current;
        if (progTarget && Date.now() < progTarget.expiresAt) {
            if (pos !== progTarget.index) {
                return;
            }
            programmaticTargetRef.current = null;
        }

        targetPageRef.current = pos;

        if (pos !== currentIndexRef.current && onIndexChange) {
            onIndexChange(pos);
        }

        const isIdle = scrollStateRef.current === 'idle';
        scheduleWindowCenterSync(pos, isIdle);
    }, [data.length, onIndexChange, scheduleWindowCenterSync]);

    if (!data || data.length === 0) {
        return null;
    }

    if (Platform.OS === 'web') {
        const safeIdx = Math.max(0, Math.min(data.length - 1, currentIndex));
        const activeItem = data[safeIdx];
        return (
            <View style={[{ flex: 1 }, style]}>
                {activeItem ? renderPage({ item: activeItem, index: safeIdx, deferWebView: false }) : null}
            </View>
        );
    }

    return (
        <PagerView
            key={pagerKey}
            ref={pagerRef}
            style={[{ flex: 1 }, style]}
            initialPage={clampedInitial}
            offscreenPageLimit={1}
            scrollEnabled={scrollEnabled}
            overScrollMode="never"
            onPageSelected={handlePageSelected}
            onPageScrollStateChanged={handlePageScrollStateChanged}
        >
            {data.map((item, idx) => {
                const distance = Math.abs(idx - windowCenter);
                const isMounted = distance <= 2;
                const deferWebView = distance > 1;
                const itemKey = keyExtractor ? keyExtractor(item, idx) : String(item?.id ?? idx);

                return (
                    <View key={itemKey} style={{ flex: 1 }}>
                        <PagerSlot
                            item={item}
                            index={idx}
                            isMounted={isMounted}
                            deferWebView={deferWebView}
                            renderPage={renderPage}
                        />
                    </View>
                );
            })}
        </PagerView>
    );
});

export default QuestionPager;
