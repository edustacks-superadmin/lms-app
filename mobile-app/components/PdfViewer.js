import React from 'react';
import { 
    Platform, 
    View, 
    Text, 
    TouchableOpacity, 
    Alert, 
    ActivityIndicator, 
    StyleSheet, 
    StatusBar, 
    useWindowDimensions, 
    PanResponder, 
    Modal, 
    TextInput,
    Animated
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Ionicons } from '@expo/vector-icons';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as ScreenCapture from 'expo-screen-capture';
import { isScreenshotProtectionEnabled } from '../lib/configService';

import Constants from 'expo-constants';
import Pdf from 'react-native-pdf';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';

export default function PdfViewer({ url, headers, ...props }) {
    // ====== ALL HOOKS AT THE TOP ======
    const pdfRef = React.useRef(null);
    const [currentPage, setCurrentPage] = React.useState(props.initialPage || 1);
    const [totalPages, setTotalPages] = React.useState(1);
    const [isScrubbing, setIsScrubbing] = React.useState(false);
    const [scrubPage, setScrubPage] = React.useState(props.initialPage || 1);
    const [jumpModalVisible, setJumpModalVisible] = React.useState(false);
    const [jumpInput, setJumpInput] = React.useState('');
    const lastCalledPageRef = React.useRef(props.initialPage || 1);

    const [isDownloading, setIsDownloading] = React.useState(false);
    const [localPdfPath, setLocalPdfPath] = React.useState(null);
    const [downloadError, setDownloadError] = React.useState(null);
    const [renderError, setRenderError] = React.useState(null);
    const [isRendering, setIsRendering] = React.useState(true);
    const [retryCount, setRetryCount] = React.useState(0);

    // ====== READING COMFORT SUITE STATES ======
    const [readingMode, setReadingMode] = React.useState('day'); // 'day' | 'sepia' | 'night'
    const [dimLevel, setDimLevel] = React.useState(0.48); // 0.30, 0.48, 0.65, 0.80
    const [keepAwake, setKeepAwake] = React.useState(true);
    const [isHorizontal, setIsHorizontal] = React.useState(false);
    const [settingsModalVisible, setSettingsModalVisible] = React.useState(false);
    const [bookmarkToast, setBookmarkToast] = React.useState(null);
    const bookmarkCheckedRef = React.useRef(false);

    // Dynamic dimensions - updates automatically on rotation
    const { width, height } = useWindowDimensions();

    const isExpoGo = Constants.appOwnership === 'expo';
    const isAndroidProd = !isExpoGo && Platform.OS === 'android';

    // Watchdog timer: ensure "Rendering..." never hangs indefinitely (e.g. native event drop on reopen)
    React.useEffect(() => {
        if (!isRendering) return;
        const timer = setTimeout(() => {
            console.log('[PdfViewer] Rendering watchdog timed out, dismissing spinner');
            setIsRendering(false);
        }, 3500);
        return () => clearTimeout(timer);
    }, [isRendering, localPdfPath]);

    const [controlsVisible, setControlsVisible] = React.useState(true);
    const scrubberOpacity = React.useRef(new Animated.Value(0)).current;
    const hideScrubberTimeoutRef = React.useRef(null);
    const isScrubbingRef = React.useRef(false);

    // Fast-scroll auto-hide timer: Fades in on scroll/touch, fades out after idle
    const showScrubberBriefly = React.useCallback((duration = 1800) => {
        if (hideScrubberTimeoutRef.current) {
            clearTimeout(hideScrubberTimeoutRef.current);
            hideScrubberTimeoutRef.current = null;
        }
        Animated.timing(scrubberOpacity, {
            toValue: 1,
            duration: 150,
            useNativeDriver: true,
        }).start();

        if (!isScrubbingRef.current) {
            hideScrubberTimeoutRef.current = setTimeout(() => {
                if (!isScrubbingRef.current) {
                    Animated.timing(scrubberOpacity, {
                        toValue: 0,
                        duration: 350,
                        useNativeDriver: true,
                    }).start();
                }
            }, duration);
        }
    }, [scrubberOpacity]);

    const scrubTimeoutRef = React.useRef(null);
    const startThumbTopRef = React.useRef(0);

    // Fast-scroll track layout calculation
    const TRACK_TOP = 80;
    const TRACK_BOTTOM = 80;
    const THUMB_HEIGHT = 40;
    const trackHeight = Math.max(160, height - TRACK_TOP - TRACK_BOTTOM);
    const maxTravel = Math.max(1, trackHeight - THUMB_HEIGHT);

    // PanResponder for vertical scrubber track on the right edge
    // Uses relative delta (gestureState.dy) anchored to current position when touched,
    // so tapping/grabbing the thumb never suddenly jumps away from the current page!
    const panResponder = React.useMemo(() => {
        return PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onStartShouldSetPanResponderCapture: () => true,
            onMoveShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponderCapture: () => true,
            onPanResponderGrant: () => {
                isScrubbingRef.current = true;
                setIsScrubbing(true);
                if (hideScrubberTimeoutRef.current) {
                    clearTimeout(hideScrubberTimeoutRef.current);
                    hideScrubberTimeoutRef.current = null;
                }
                Animated.timing(scrubberOpacity, {
                    toValue: 1,
                    duration: 100,
                    useNativeDriver: true,
                }).start();

                // Anchor to current page's thumb position so touching NEVER jumps
                const currentProgress = totalPages > 1 ? (currentPage - 1) / (totalPages - 1) : 0;
                startThumbTopRef.current = currentProgress * maxTravel;
                setScrubPage(currentPage);
                try {
                    Haptics.selectionAsync();
                } catch (_) {}
            },
            onPanResponderMove: (evt, gestureState) => {
                // Calculate new position relative to where the thumb was when pressed
                const newThumbTop = Math.max(0, Math.min(maxTravel, startThumbTopRef.current + gestureState.dy));
                const ratio = maxTravel > 0 ? newThumbTop / maxTravel : 0;
                const targetPage = Math.max(1, Math.min(totalPages, Math.round(ratio * (totalPages - 1)) + 1));
                
                // Update thumb visual number immediately
                setScrubPage(targetPage);

                // Cancel previous debounced jump
                if (scrubTimeoutRef.current) {
                    clearTimeout(scrubTimeoutRef.current);
                }

                // Debounce native setPage so Pdfium background thread doesn't crash
                scrubTimeoutRef.current = setTimeout(() => {
                    if (pdfRef.current && targetPage !== lastCalledPageRef.current) {
                        lastCalledPageRef.current = targetPage;
                        try {
                            pdfRef.current.setPage(targetPage);
                        } catch (e) {
                            console.warn('[PdfViewer] setPage debounced error:', e);
                        }
                    }
                }, 200);
            },
            onPanResponderRelease: (evt, gestureState) => {
                isScrubbingRef.current = false;
                setIsScrubbing(false);
                if (scrubTimeoutRef.current) {
                    clearTimeout(scrubTimeoutRef.current);
                    scrubTimeoutRef.current = null;
                }

                const newThumbTop = Math.max(0, Math.min(maxTravel, startThumbTopRef.current + gestureState.dy));
                const ratio = maxTravel > 0 ? newThumbTop / maxTravel : 0;
                const finalPage = Math.max(1, Math.min(totalPages, Math.round(ratio * (totalPages - 1)) + 1));
                
                setScrubPage(finalPage);
                setCurrentPage(finalPage);
                lastCalledPageRef.current = finalPage;

                // Final single jump on release
                try {
                    if (pdfRef.current) {
                        pdfRef.current.setPage(finalPage);
                    }
                } catch (e) {
                    console.warn('[PdfViewer] setPage on release error:', e);
                }

                showScrubberBriefly(1500);
            },
            onPanResponderTerminate: () => {
                isScrubbingRef.current = false;
                setIsScrubbing(false);
                if (scrubTimeoutRef.current) {
                    clearTimeout(scrubTimeoutRef.current);
                    scrubTimeoutRef.current = null;
                }
                showScrubberBriefly(1000);
            },
        });
    }, [totalPages, maxTravel, height, currentPage, showScrubberBriefly, scrubberOpacity]);

    // Cleanup timers on unmount
    React.useEffect(() => {
        return () => {
            if (scrubTimeoutRef.current) {
                clearTimeout(scrubTimeoutRef.current);
            }
            if (hideScrubberTimeoutRef.current) {
                clearTimeout(hideScrubberTimeoutRef.current);
            }
        };
    }, []);

    // Enable auto-rotate when PDF viewer mounts, lock back when unmounting
    React.useEffect(() => {
        const enableAutoRotate = async () => {
            try {
                await ScreenOrientation.unlockAsync();
            } catch (e) {
                console.log('Could not unlock orientation:', e);
            }
        };

        enableAutoRotate();

        // Cleanup: lock back to portrait when leaving PDF viewer
        return () => {
            ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => { });
        };
    }, []);

    // Screenshot Protection for PDF Viewer
    React.useEffect(() => {
        let isMounted = true;
        const initProtection = async () => {
            try {
                const shouldBlock = await isScreenshotProtectionEnabled('pdf');
                if (shouldBlock && isMounted) {
                    await ScreenCapture.preventScreenCaptureAsync();
                }
            } catch (e) {
                console.warn('Error setting PDF screen capture protection:', e);
            }
        };
        initProtection();

        return () => {
            isMounted = false;
            isScreenshotProtectionEnabled('global').then(isGlobal => {
                if (!isGlobal) {
                    ScreenCapture.allowScreenCaptureAsync().catch(() => {});
                }
            });
        };
    }, []);

    // Append platform param if not already present
    const finalUrl = React.useMemo(() => {
        if (!url) return '';
        if (url.includes('platform=mobile')) return url;
        return url.includes('?') ? `${url}&platform=mobile` : `${url}?platform=mobile`;
    }, [url]);

    // Derive a stable cache & bookmark key
    const fileKey = React.useMemo(() => {
        if (!finalUrl) return 'doc';
        if (finalUrl.includes('id=')) {
            return finalUrl.split('id=')[1]?.split('&')[0];
        }
        const cleanPath = finalUrl.split('?')[0];
        const lastPart = cleanPath.split('/').pop();
        return lastPart ? lastPart.replace(/[^a-zA-Z0-9_-]/g, '_') : 'doc';
    }, [finalUrl]);

    // Load persisted reading preferences from AsyncStorage
    React.useEffect(() => {
        let isMounted = true;
        const loadPreferences = async () => {
            try {
                const [savedMode, savedDim, savedAwake, savedHorizontal] = await Promise.all([
                    AsyncStorage.getItem('pdf_reading_mode'),
                    AsyncStorage.getItem('pdf_dim_level'),
                    AsyncStorage.getItem('pdf_keep_awake'),
                    AsyncStorage.getItem('pdf_is_horizontal'),
                ]);
                if (!isMounted) return;
                if (savedMode && ['day', 'sepia', 'night'].includes(savedMode)) {
                    setReadingMode(savedMode);
                }
                if (savedDim) {
                    const parsed = parseFloat(savedDim);
                    if (!isNaN(parsed) && parsed >= 0.1 && parsed <= 0.9) {
                        setDimLevel(parsed);
                    }
                }
                if (savedAwake !== null) {
                    setKeepAwake(savedAwake === 'true');
                }
                if (savedHorizontal !== null) {
                    setIsHorizontal(savedHorizontal === 'true');
                }
            } catch (e) {
                console.warn('[PdfViewer] Could not load reading preferences:', e);
            }
        };
        loadPreferences();
        return () => {
            isMounted = false;
        };
    }, []);

    // Keep screen awake while reading
    React.useEffect(() => {
        if (keepAwake) {
            activateKeepAwakeAsync('PdfReader').catch(() => {});
        } else {
            deactivateKeepAwake('PdfReader').catch(() => {});
        }
        return () => {
            deactivateKeepAwake('PdfReader').catch(() => {});
        };
    }, [keepAwake]);

    // Preference Update Handlers
    const updateReadingMode = async (mode) => {
        setReadingMode(mode);
        try {
            await AsyncStorage.setItem('pdf_reading_mode', mode);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        } catch (e) {}
    };

    const updateDimLevel = async (level) => {
        setDimLevel(level);
        try {
            await AsyncStorage.setItem('pdf_dim_level', String(level));
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        } catch (e) {}
    };

    const toggleKeepAwake = async () => {
        const next = !keepAwake;
        setKeepAwake(next);
        try {
            await AsyncStorage.setItem('pdf_keep_awake', String(next));
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        } catch (e) {}
    };

    const toggleLayoutDirection = async () => {
        const next = !isHorizontal;
        setIsHorizontal(next);
        try {
            await AsyncStorage.setItem('pdf_is_horizontal', String(next));
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        } catch (e) {}
    };

    // Auto-Resume Bookmark Helpers
    const checkBookmark = React.useCallback(async (numPages) => {
        if (bookmarkCheckedRef.current || !fileKey) return;
        bookmarkCheckedRef.current = true;
        try {
            if (!props.initialPage || props.initialPage <= 1) {
                const savedStr = await AsyncStorage.getItem(`pdf_bookmark_${fileKey}`);
                const savedPage = parseInt(savedStr, 10);
                if (savedPage && savedPage > 1 && savedPage <= numPages) {
                    console.log(`[PdfViewer] Auto-resuming saved bookmark: Page ${savedPage}`);
                    setCurrentPage(savedPage);
                    setScrubPage(savedPage);
                    if (pdfRef.current) {
                        lastCalledPageRef.current = savedPage;
                        try {
                            pdfRef.current.setPage(savedPage);
                        } catch (e) {}
                    }
                    setBookmarkToast(`Resumed from page ${savedPage}`);
                    setTimeout(() => setBookmarkToast(null), 3000);
                }
            }
        } catch (e) {
            console.warn('[PdfViewer] Check bookmark error:', e);
        }
    }, [fileKey, props.initialPage]);

    const saveBookmark = React.useCallback((page) => {
        if (!fileKey || page < 1) return;
        AsyncStorage.setItem(`pdf_bookmark_${fileKey}`, String(page)).catch(() => {});

        // Save metadata for Unified Bookmark Hub
        const metaObj = {
            fileKey,
            title: props.title || 'Course Material',
            page,
            totalPages: totalPages || 0,
            contentId: props.contentId || null,
            url: finalUrl,
            updatedAt: new Date().toISOString()
        };
        AsyncStorage.setItem(`pdf_meta_${fileKey}`, JSON.stringify(metaObj)).catch(() => {});
    }, [fileKey, props.title, props.contentId, totalPages, finalUrl]);

    // Download PDF to local cache first (avoids SSL/network issues with react-native-pdf)
    React.useEffect(() => {
        if (!isAndroidProd || !finalUrl) return;

        let isMounted = true;

        const downloadPdf = async () => {
            try {
                setIsDownloading(true);
                setDownloadError(null);
                setRenderError(null);
                setIsRendering(true);

                const filename = `pdf_${fileKey}.pdf`;
                const fileUri = `${FileSystem.cacheDirectory}${filename}`;

                // Check if file already exists in cache
                const fileInfo = await FileSystem.getInfoAsync(fileUri);
                if (fileInfo.exists) {
                    if (fileInfo.size > 2000) {
                        // Check header to ensure it's not a corrupt HTML response
                        const header = await FileSystem.readAsStringAsync(fileUri, { length: 30 }).catch(() => '');
                        if (!header.toLowerCase().includes('<!doctype') && !header.toLowerCase().includes('<html')) {
                            console.log('Using valid cached PDF:', fileUri, 'size:', fileInfo.size);
                            if (isMounted) {
                                setLocalPdfPath(fileUri);
                                setIsDownloading(false);
                                if (localPdfPath === fileUri) {
                                    setIsRendering(false);
                                }
                            }
                            return;
                        }
                    }
                    // Invalid/corrupt cached file, remove it
                    console.log('Removing corrupt cached PDF:', fileUri);
                    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
                }

                // Download the PDF
                console.log('Downloading PDF to cache from:', finalUrl);
                const downloadRes = await FileSystem.downloadAsync(finalUrl, fileUri, {
                    headers: { ...headers, 'x-platform': 'mobile' }
                });

                if (downloadRes.status === 200) {
                    const postInfo = await FileSystem.getInfoAsync(downloadRes.uri);
                    if (!postInfo.exists || postInfo.size < 1000) {
                        await FileSystem.deleteAsync(downloadRes.uri, { idempotent: true }).catch(() => {});
                        throw new Error('Downloaded PDF is empty or incomplete.');
                    }

                    // Check for HTML response disguised as 200 OK
                    const preview = await FileSystem.readAsStringAsync(downloadRes.uri, { length: 30 }).catch(() => '');
                    if (preview.toLowerCase().includes('<!doctype') || preview.toLowerCase().includes('<html')) {
                        await FileSystem.deleteAsync(downloadRes.uri, { idempotent: true }).catch(() => {});
                        throw new Error('Server returned an invalid page instead of a PDF document.');
                    }

                    console.log('PDF downloaded and verified successfully:', downloadRes.uri, 'size:', postInfo.size);
                    if (isMounted) {
                        setLocalPdfPath(downloadRes.uri);
                    }
                } else {
                    let errorMsg = `Server returned status ${downloadRes.status}`;
                    if (downloadRes.status === 404) {
                        errorMsg = 'PDF document not found on server.';
                    } else if (downloadRes.status === 403) {
                        errorMsg = 'Access to this PDF is restricted.';
                    } else if (downloadRes.status === 503) {
                        errorMsg = 'Server temporarily unavailable. Please try again.';
                    }
                    if (isMounted) {
                        setDownloadError(errorMsg);
                    }
                }
            } catch (err) {
                console.error('PDF Download Error:', err);
                if (isMounted) {
                    setDownloadError(err.message || 'Network error occurred while fetching PDF.');
                }
            } finally {
                if (isMounted) {
                    setIsDownloading(false);
                }
            }
        };

        downloadPdf();

        return () => {
            isMounted = false;
        };
    }, [finalUrl, isAndroidProd, retryCount]);

    // ====== HELPER FUNCTIONS ======
    const handleOpenExternally = async () => {
        if (isDownloading) return;

        try {
            setIsDownloading(true);
            let targetFileUri = localPdfPath;

            // If we don't have a valid local PDF yet, download one
            if (!targetFileUri) {
                const downloadUrl = finalUrl;
                const filename = `external_${Date.now()}.pdf`;
                const fileUri = `${FileSystem.cacheDirectory}${filename}`;

                const downloadRes = await FileSystem.downloadAsync(downloadUrl, fileUri, {
                    headers: { ...headers, 'x-platform': 'mobile' }
                });

                if (downloadRes.status === 200) {
                    targetFileUri = downloadRes.uri;
                } else {
                    Alert.alert('Download Failed', `Could not download PDF (Server status: ${downloadRes.status})`);
                    return;
                }
            }

            const contentUri = await FileSystem.getContentUriAsync(targetFileUri);

            if (Platform.OS === 'android') {
                try {
                    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
                        data: contentUri,
                        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
                        type: 'application/pdf',
                    });
                } catch (intentError) {
                    if (intentError.message?.includes('already started')) {
                        console.log('Intent already started, ignoring duplicate');
                    } else {
                        throw intentError;
                    }
                }
            }
        } catch (error) {
            console.error('PDF External Open Error:', error);
            Alert.alert('Could Not Open PDF', error.message || 'Please install a PDF reader app like Google Drive or Adobe Acrobat.');
        } finally {
            setIsDownloading(false);
        }
    };

    const retryDownload = async () => {
        setDownloadError(null);
        setRenderError(null);
        if (localPdfPath) {
            await FileSystem.deleteAsync(localPdfPath, { idempotent: true }).catch(() => {});
        }
        setLocalPdfPath(null);
        setIsRendering(true);
        setRetryCount(prev => prev + 1);
    };

    const jumpByPages = (delta) => {
        const targetPage = Math.max(1, Math.min(totalPages, currentPage + delta));
        setCurrentPage(targetPage);
        setScrubPage(targetPage);
        if (pdfRef.current) {
            lastCalledPageRef.current = targetPage;
            try {
                pdfRef.current.setPage(targetPage);
            } catch (e) {
                console.warn('[PdfViewer] jumpByPages error:', e);
            }
        }
    };

    const handleJumpToPage = () => {
        const pageNum = parseInt(jumpInput, 10);
        if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
            setCurrentPage(pageNum);
            setScrubPage(pageNum);
            if (pdfRef.current) {
                lastCalledPageRef.current = pageNum;
                try {
                    pdfRef.current.setPage(pageNum);
                } catch (e) {
                    console.warn('[PdfViewer] handleJumpToPage error:', e);
                }
            }
            setJumpModalVisible(false);
        } else {
            Alert.alert('Invalid Page', `Please enter a valid page number between 1 and ${totalPages}.`);
        }
    };

    // ====== RENDER LOGIC ======

    // No URL provided
    if (!url) {
        return (
            <View style={styles.centerContainer}>
                <Text style={styles.grayText}>No PDF URL provided</Text>
            </View>
        );
    }

    // iOS: WebView handles PDF natively
    if (Platform.OS === 'ios') {
        return (
            <WebView
                source={{ uri: url, headers: headers }}
                style={{ flex: 1, backgroundColor: '#0f172a' }}
                originWhitelist={['*']}
            />
        );
    }

    // Android Production: Download first, then render with react-native-pdf
    if (isAndroidProd) {
        // Show download or render error
        if (downloadError || renderError) {
            return (
                <View style={styles.centerContainer}>
                    <Ionicons name="warning-outline" size={48} color="#ef4444" style={{ marginBottom: 16 }} />
                    <Text style={styles.errorText}>{downloadError || renderError}</Text>
                    <View style={styles.buttonRow}>
                        <TouchableOpacity onPress={retryDownload} style={[styles.button, { marginRight: 10 }]}>
                            <Ionicons name="refresh-outline" size={18} color="white" />
                            <Text style={styles.buttonText}>Retry</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={handleOpenExternally} style={styles.button}>
                            <Ionicons name="open-outline" size={18} color="white" />
                            <Text style={styles.buttonText}>Open in External App</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            );
        }

        // Show download progress
        if (isDownloading || !localPdfPath) {
            return (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color="#2563EB" />
                    <Text style={styles.grayText}>Loading PDF...</Text>
                </View>
            );
        }

        // Render PDF from local file - FULL SCREEN with fast scrollbar scrubber
        const activePage = isScrubbing ? scrubPage : currentPage;
        const currentThumbProgress = totalPages > 1 ? (activePage - 1) / (totalPages - 1) : 0;
        const thumbTop = Math.max(0, Math.min(maxTravel, currentThumbProgress * maxTravel));

        return (
            <View style={{ flex: 1, backgroundColor: readingMode === 'night' ? '#090d16' : readingMode === 'sepia' ? '#261c14' : '#0f172a' }}>
                <StatusBar hidden={true} />
                <Pdf
                    key={`${localPdfPath}_${isHorizontal ? 'h' : 'v'}`}
                    ref={pdfRef}
                    source={{ uri: localPdfPath }}
                    page={props.initialPage || 1}
                    fitPolicy={isHorizontal ? 2 : 0}
                    spacing={8}
                    singlePage={false}
                    trustAllCerts={false}
                    onPageSingleTap={() => {
                        setControlsVisible(prev => {
                            const next = !prev;
                            if (next) {
                                showScrubberBriefly(2500);
                            }
                            return next;
                        });
                    }}
                    onPageChanged={(page, numberOfPages) => {
                        console.log(`[PdfViewer] Page changed: ${page} / ${numberOfPages}`);
                        setIsRendering(false);
                        if (!isScrubbing) {
                            setCurrentPage(page);
                            setScrubPage(page);
                            showScrubberBriefly(1500);
                        }
                        setTotalPages(numberOfPages);
                        saveBookmark(page);
                        if (props.onPageChanged) {
                            props.onPageChanged(page);
                        }
                    }}
                    style={{ 
                        flex: 1, 
                        width: width, 
                        height: height, 
                        backgroundColor: readingMode === 'night' ? '#090d16' : readingMode === 'sepia' ? '#261c14' : '#0f172a' 
                    }}
                    enablePaging={isHorizontal}
                    horizontal={isHorizontal}
                    showsVerticalScrollIndicator={!isHorizontal}
                    showsHorizontalScrollIndicator={isHorizontal}
                    onLoadProgress={(percent) => {
                        console.log(`PDF Rendering: ${Math.round(percent * 100)}%`);
                        if (percent >= 1) {
                            setIsRendering(false);
                        }
                    }}
                    onLoadComplete={(numberOfPages, filePath) => {
                        console.log(`PDF Rendered: ${numberOfPages} pages`);
                        setTotalPages(numberOfPages);
                        setIsRendering(false);
                        checkBookmark(numberOfPages);
                        showScrubberBriefly(1200);
                    }}
                    onError={(error) => {
                        console.error('PDF Render Error:', error);
                        setIsRendering(false);
                        setRenderError('Could not display PDF internally.');
                        Alert.alert(
                            'PDF Viewer Notice',
                            'Could not render PDF in the built-in viewer. Would you like to open it with your device\'s PDF reader (e.g. Google Drive, Adobe Acrobat)?',
                            [
                                { text: 'Cancel', style: 'cancel' },
                                { text: 'Open in App', onPress: handleOpenExternally }
                            ]
                        );
                    }}
                />

                {/* Reading Comfort Ambient Filter Overlay (Non-blocking: touches pass through 100%) */}
                {readingMode === 'night' && (
                    <View 
                        style={[
                            StyleSheet.absoluteFillObject, 
                            { backgroundColor: `rgba(9, 13, 22, ${dimLevel})` }
                        ]} 
                        pointerEvents="none" 
                    />
                )}
                {readingMode === 'sepia' && (
                    <View 
                        style={[
                            StyleSheet.absoluteFillObject, 
                            { backgroundColor: 'rgba(244, 226, 198, 0.32)' }
                        ]} 
                        pointerEvents="none" 
                    />
                )}

                {/* Auto-Resume Bookmark Toast Notification */}
                {bookmarkToast && (
                    <View style={styles.toastContainer} pointerEvents="none">
                        <Ionicons name="bookmark" size={14} color="#60a5fa" />
                        <Text style={styles.toastText}>{bookmarkToast}</Text>
                    </View>
                )}

                {/* Right-Side Fast-Scroller Track & Thumb (Vertical continuous mode only) */}
                {totalPages > 1 && !isRendering && !isHorizontal && (
                    <Animated.View 
                        style={[
                            styles.scrubberContainer, 
                            { 
                                top: TRACK_TOP, 
                                height: trackHeight,
                                opacity: scrubberOpacity
                            }
                        ]}
                        pointerEvents="box-none"
                    >
                        {/* Subtle vertical track rail - only visible while actively scrubbing */}
                        {isScrubbing && (
                            <View style={styles.scrubberRail} pointerEvents="none" />
                        )}

                        {/* Floating page tooltip badge beside thumb during active scrubbing */}
                        {isScrubbing && (
                            <View 
                                style={[
                                    styles.scrubberTooltip, 
                                    { top: Math.max(0, Math.min(maxTravel, thumbTop - 4)) }
                                ]} 
                                pointerEvents="none"
                            >
                                <Text style={styles.scrubberTooltipText}>
                                    Page {scrubPage} of {totalPages}
                                </Text>
                            </View>
                        )}

                        {/* Draggable Scrubber Thumb (Only this captures touch gestures) */}
                        <View 
                            style={[
                                styles.scrubberThumb, 
                                { top: thumbTop },
                                isScrubbing ? styles.scrubberThumbActive : styles.scrubberThumbSlim
                            ]}
                            hitSlop={{ top: 14, bottom: 14, left: 24, right: 8 }}
                            {...panResponder.panHandlers}
                        >
                            {isScrubbing ? (
                                <Ionicons name="swap-vertical" size={11} color="#ffffff" />
                            ) : null}
                        </View>
                    </Animated.View>
                )}

                {/* Quick Navigation Pill at Bottom */}
                {totalPages > 1 && !isRendering && controlsVisible && (
                    <View style={styles.bottomNavPill}>
                        <TouchableOpacity
                            style={styles.navPageButton}
                            onPress={() => jumpByPages(-5)}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="play-back" size={13} color="#94a3b8" />
                            <Text style={styles.navButtonSubText}>-5</Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                            style={styles.pageInfoButton}
                            onPress={() => {
                                setJumpInput(String(currentPage));
                                setJumpModalVisible(true);
                            }}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.pageInfoText}>
                                Page <Text style={{ color: '#60a5fa', fontWeight: 'bold' }}>{currentPage}</Text> of {totalPages}
                            </Text>
                            <Ionicons name="search-outline" size={12} color="#60a5fa" style={{ marginLeft: 5 }} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.navPageButton}
                            onPress={() => jumpByPages(5)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.navButtonSubText}>+5</Text>
                            <Ionicons name="play-forward" size={13} color="#94a3b8" />
                        </TouchableOpacity>

                        {/* Reading Comfort & Settings Button */}
                        <TouchableOpacity
                            style={styles.navComfortButton}
                            onPress={() => setSettingsModalVisible(true)}
                            activeOpacity={0.7}
                        >
                            <Ionicons 
                                name={readingMode === 'night' ? "moon" : readingMode === 'sepia' ? "book" : "sunny"} 
                                size={14} 
                                color={readingMode === 'night' ? "#c084fc" : readingMode === 'sepia' ? "#fbbf24" : "#94a3b8"} 
                            />
                        </TouchableOpacity>
                    </View>
                )}

                {/* Single Page Floating Comfort Button (for 1-page documents) */}
                {totalPages <= 1 && !isRendering && controlsVisible && (
                    <TouchableOpacity
                        style={styles.singlePageComfortButton}
                        onPress={() => setSettingsModalVisible(true)}
                        activeOpacity={0.8}
                    >
                        <Ionicons 
                            name={readingMode === 'night' ? "moon" : readingMode === 'sepia' ? "book" : "sunny"} 
                            size={16} 
                            color={readingMode === 'night' ? "#c084fc" : readingMode === 'sepia' ? "#fbbf24" : "#e2e8f0"} 
                        />
                        <Text style={styles.singlePageComfortText}>Display</Text>
                    </TouchableOpacity>
                )}

                {/* Reading Comfort & Eye Care Modal */}
                <Modal
                    visible={settingsModalVisible}
                    transparent={true}
                    animationType="fade"
                    onRequestClose={() => setSettingsModalVisible(false)}
                >
                    <TouchableOpacity 
                        style={styles.modalBackdrop} 
                        activeOpacity={1} 
                        onPress={() => setSettingsModalVisible(false)}
                    >
                        <View style={styles.settingsModalContent} onStartShouldSetResponder={() => true}>
                            {/* Modal Header */}
                            <View style={styles.settingsHeader}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    <Ionicons name="eye-outline" size={20} color="#60a5fa" style={{ marginRight: 8 }} />
                                    <Text style={styles.settingsTitle}>Reading Comfort</Text>
                                </View>
                                <TouchableOpacity 
                                    onPress={() => setSettingsModalVisible(false)}
                                    style={styles.settingsCloseButton}
                                >
                                    <Ionicons name="close" size={20} color="#94a3b8" />
                                </TouchableOpacity>
                            </View>

                            {/* Section: Appearance Theme */}
                            <Text style={styles.sectionLabel}>APPEARANCE MODE</Text>
                            <View style={styles.modesRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.modeCard,
                                        readingMode === 'day' && styles.modeCardActiveDay
                                    ]}
                                    onPress={() => updateReadingMode('day')}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons 
                                        name="sunny" 
                                        size={22} 
                                        color={readingMode === 'day' ? '#3b82f6' : '#94a3b8'} 
                                    />
                                    <Text style={[
                                        styles.modeCardTitle,
                                        readingMode === 'day' && { color: '#60a5fa' }
                                    ]}>Day</Text>
                                    <Text style={styles.modeCardSub}>Natural</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        styles.modeCard,
                                        readingMode === 'sepia' && styles.modeCardActiveSepia
                                    ]}
                                    onPress={() => updateReadingMode('sepia')}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons 
                                        name="book" 
                                        size={22} 
                                        color={readingMode === 'sepia' ? '#f59e0b' : '#94a3b8'} 
                                    />
                                    <Text style={[
                                        styles.modeCardTitle,
                                        readingMode === 'sepia' && { color: '#fbbf24' }
                                    ]}>Sepia</Text>
                                    <Text style={styles.modeCardSub}>Warm Paper</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[
                                        styles.modeCard,
                                        readingMode === 'night' && styles.modeCardActiveNight
                                    ]}
                                    onPress={() => updateReadingMode('night')}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons 
                                        name="moon" 
                                        size={22} 
                                        color={readingMode === 'night' ? '#c084fc' : '#94a3b8'} 
                                    />
                                    <Text style={[
                                        styles.modeCardTitle,
                                        readingMode === 'night' && { color: '#c084fc' }
                                    ]}>Night</Text>
                                    <Text style={styles.modeCardSub}>Dimmed</Text>
                                </TouchableOpacity>
                            </View>

                            {/* Section: Night Dimmer Intensity (when Night mode active) */}
                            {readingMode === 'night' && (
                                <View style={{ marginBottom: 12 }}>
                                    <Text style={styles.sectionLabel}>NIGHT DIMMER INTENSITY</Text>
                                    <View style={styles.dimRow}>
                                        {[
                                            { label: '30%', sub: 'Subtle', val: 0.30 },
                                            { label: '50%', sub: 'Normal', val: 0.48 },
                                            { label: '65%', sub: 'Deep', val: 0.65 },
                                            { label: '80%', sub: 'Max', val: 0.80 },
                                        ].map((item) => (
                                            <TouchableOpacity
                                                key={item.val}
                                                style={[
                                                    styles.dimPill,
                                                    dimLevel === item.val && styles.dimPillActive
                                                ]}
                                                onPress={() => updateDimLevel(item.val)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={[
                                                    styles.dimPillText,
                                                    dimLevel === item.val && styles.dimPillTextActive
                                                ]}>
                                                    {item.label}
                                                </Text>
                                                <Text style={[
                                                    styles.dimPillSubText,
                                                    dimLevel === item.val && styles.dimPillSubTextActive
                                                ]}>
                                                    {item.sub}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            )}

                            {/* Section: Study Preferences */}
                            <Text style={styles.sectionLabel}>STUDY PREFERENCES</Text>

                            {/* Keep Screen Awake Toggle */}
                            <TouchableOpacity
                                style={styles.settingItemRow}
                                onPress={toggleKeepAwake}
                                activeOpacity={0.7}
                            >
                                <View style={styles.settingItemLeft}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                        <Ionicons 
                                            name="bulb-outline" 
                                            size={16} 
                                            color={keepAwake ? '#fbbf24' : '#94a3b8'} 
                                            style={{ marginRight: 6 }} 
                                        />
                                        <Text style={styles.settingItemTitle}>Keep Screen Awake</Text>
                                    </View>
                                    <Text style={styles.settingItemDesc}>
                                        Prevents screen timeout during long study sessions
                                    </Text>
                                </View>
                                <View style={[
                                    styles.toggleBadge,
                                    keepAwake && styles.toggleBadgeActive
                                ]}>
                                    <Text style={[
                                        styles.toggleBadgeText,
                                        keepAwake && styles.toggleBadgeTextActive
                                    ]}>
                                        {keepAwake ? 'ON' : 'OFF'}
                                    </Text>
                                </View>
                            </TouchableOpacity>

                            {/* Reading Layout Flow Toggle */}
                            <View style={styles.settingItemRow}>
                                <View style={styles.settingItemLeft}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                        <Ionicons 
                                            name="swap-horizontal-outline" 
                                            size={16} 
                                            color="#60a5fa" 
                                            style={{ marginRight: 6 }} 
                                        />
                                        <Text style={styles.settingItemTitle}>Reading Flow</Text>
                                    </View>
                                    <Text style={styles.settingItemDesc}>
                                        {isHorizontal ? 'Horizontal page-by-page book flip' : 'Continuous vertical scrolling'}
                                    </Text>
                                </View>
                                <View style={styles.segmentRow}>
                                    <TouchableOpacity
                                        style={[
                                            styles.segmentButton,
                                            !isHorizontal && styles.segmentButtonActive
                                        ]}
                                        onPress={() => isHorizontal && toggleLayoutDirection()}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={[
                                            styles.segmentText,
                                            !isHorizontal && styles.segmentTextActive
                                        ]}>Vertical</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            styles.segmentButton,
                                            isHorizontal && styles.segmentButtonActive
                                        ]}
                                        onPress={() => !isHorizontal && toggleLayoutDirection()}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={[
                                            styles.segmentText,
                                            isHorizontal && styles.segmentTextActive
                                        ]}>Flip</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Done Button */}
                            <TouchableOpacity
                                style={styles.doneButton}
                                onPress={() => setSettingsModalVisible(false)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.doneButtonText}>Done</Text>
                            </TouchableOpacity>
                        </View>
                    </TouchableOpacity>
                </Modal>

                {/* Jump to Page Modal */}
                <Modal
                    visible={jumpModalVisible}
                    transparent={true}
                    animationType="fade"
                    onRequestClose={() => setJumpModalVisible(false)}
                >
                    <TouchableOpacity 
                        style={styles.modalBackdrop} 
                        activeOpacity={1} 
                        onPress={() => setJumpModalVisible(false)}
                    >
                        <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
                            <Text style={styles.modalTitle}>Jump to Page</Text>
                            <Text style={styles.modalSubtitle}>Enter page number (1 - {totalPages})</Text>

                            <TextInput
                                style={styles.modalInput}
                                keyboardType="number-pad"
                                value={jumpInput}
                                onChangeText={setJumpInput}
                                autoFocus={true}
                                selectTextOnFocus={true}
                                placeholder="1"
                                placeholderTextColor="#64748b"
                            />

                            <View style={styles.modalButtonRow}>
                                <TouchableOpacity
                                    style={styles.modalCancelButton}
                                    onPress={() => setJumpModalVisible(false)}
                                >
                                    <Text style={styles.modalCancelButtonText}>Cancel</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.modalJumpButton}
                                    onPress={handleJumpToPage}
                                >
                                    <Text style={styles.modalJumpButtonText}>Go to Page</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </TouchableOpacity>
                </Modal>

                {isRendering && (
                    <View style={styles.overlay} pointerEvents="none">
                        <ActivityIndicator size="large" color="#2563EB" />
                        <Text style={styles.grayText}>Rendering...</Text>
                    </View>
                )}
            </View>
        );
    }

    // Fallback: system viewer / dev build
    return (
        <View style={styles.centerContainer}>
            <Ionicons name="shield-checkmark-outline" size={64} color="#10b981" style={{ marginBottom: 20 }} />
            <Text style={styles.versionText}>BUILD VERSION: V7</Text>
            <Text style={styles.modeText}>Mode: {isExpoGo ? 'Expo Go' : 'Dev Build'}</Text>
            <Text style={styles.infoText}>
                {isExpoGo
                    ? "In production, this PDF opens inside the app. For testing, use the button below."
                    : "Open this document in your device's PDF viewer."}
            </Text>
            <TouchableOpacity
                onPress={handleOpenExternally}
                disabled={isDownloading}
                style={[styles.mainButton, isDownloading && styles.disabledButton]}
            >
                {isDownloading ? (
                    <ActivityIndicator color="white" style={{ marginRight: 8 }} />
                ) : (
                    <Ionicons name="open-outline" size={20} color="white" style={{ marginRight: 8 }} />
                )}
                <Text style={styles.buttonText}>
                    {isDownloading ? 'Downloading...' : 'Open PDF'}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#0f172a',
        padding: 20,
    },
    grayText: {
        color: '#94a3b8',
        marginTop: 10,
    },
    errorText: {
        color: '#fca5a5',
        textAlign: 'center',
        marginBottom: 20,
    },
    buttonRow: {
        flexDirection: 'row',
        marginTop: 10,
    },
    button: {
        backgroundColor: '#2563EB',
        padding: 12,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
    },
    buttonText: {
        color: 'white',
        fontWeight: 'bold',
        marginLeft: 6,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#0f172a',
    },
    floatingButton: {
        position: 'absolute',
        bottom: 30,
        right: 20,
        backgroundColor: '#2563EB',
        padding: 12,
        borderRadius: 30,
        elevation: 5,
        flexDirection: 'row',
        alignItems: 'center',
    },
    floatingButtonText: {
        color: 'white',
        fontWeight: 'bold',
        marginLeft: 8,
    },
    versionText: {
        color: '#60a5fa',
        fontSize: 12,
        marginBottom: 10,
        textAlign: 'center',
        fontWeight: 'bold',
    },
    modeText: {
        color: '#94a3b8',
        fontSize: 11,
        marginBottom: 20,
        textAlign: 'center',
    },
    infoText: {
        color: '#94a3b8',
        fontSize: 14,
        marginBottom: 30,
        textAlign: 'center',
    },
    mainButton: {
        backgroundColor: '#2563EB',
        paddingHorizontal: 24,
        paddingVertical: 14,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
    },
    disabledButton: {
        backgroundColor: '#475569',
    },
    // Fast Scroller Styles
    scrubberContainer: {
        position: 'absolute',
        right: 0,
        width: 36,
        zIndex: 50,
        alignItems: 'flex-end',
    },
    scrubberRail: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        right: 4,
        width: 2,
        backgroundColor: 'rgba(59, 130, 246, 0.3)',
        borderRadius: 1,
    },
    scrubberThumb: {
        position: 'absolute',
        right: 2,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrubberThumbSlim: {
        width: 4.5,
        height: 38,
        backgroundColor: 'rgba(96, 165, 250, 0.85)',
        borderRadius: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.25,
        shadowRadius: 2,
        elevation: 3,
    },
    scrubberThumbActive: {
        width: 22,
        height: 40,
        backgroundColor: '#2563eb',
        borderColor: '#93c5fd',
        borderWidth: 1.5,
        borderRadius: 11,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.4,
        shadowRadius: 5,
        elevation: 8,
    },
    scrubberTooltip: {
        position: 'absolute',
        right: 28,
        backgroundColor: 'rgba(15, 23, 42, 0.94)',
        borderColor: '#3b82f6',
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.4,
        shadowRadius: 5,
        elevation: 10,
    },
    scrubberTooltipText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    // Bottom Navigator Pill
    bottomNavPill: {
        position: 'absolute',
        bottom: 24,
        alignSelf: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.90)',
        borderColor: 'rgba(148, 163, 184, 0.25)',
        borderWidth: 1,
        borderRadius: 24,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        zIndex: 40,
    },
    pageInfoButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 4,
    },
    pageInfoText: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '600',
    },
    navPageButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    navButtonSubText: {
        color: '#cbd5e1',
        fontSize: 11,
        fontWeight: 'bold',
        marginHorizontal: 2,
    },
    // Jump Modal
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalContent: {
        width: '100%',
        maxWidth: 320,
        backgroundColor: '#1e293b',
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: '#334155',
        elevation: 12,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#f8fafc',
        marginBottom: 4,
    },
    modalSubtitle: {
        fontSize: 13,
        color: '#94a3b8',
        marginBottom: 16,
    },
    modalInput: {
        backgroundColor: '#0f172a',
        borderWidth: 1.5,
        borderColor: '#3b82f6',
        borderRadius: 10,
        color: '#ffffff',
        fontSize: 20,
        fontWeight: 'bold',
        textAlign: 'center',
        paddingVertical: 10,
        marginBottom: 20,
    },
    modalButtonRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
    },
    modalCancelButton: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    modalCancelButtonText: {
        color: '#94a3b8',
        fontWeight: '600',
        fontSize: 14,
    },
    modalJumpButton: {
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 8,
        backgroundColor: '#2563eb',
    },
    modalJumpButtonText: {
        color: '#ffffff',
        fontWeight: 'bold',
        fontSize: 14,
    },
    // Auto-Resume Toast
    toastContainer: {
        position: 'absolute',
        top: 24,
        alignSelf: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.94)',
        borderColor: 'rgba(59, 130, 246, 0.45)',
        borderWidth: 1,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 7,
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.35,
        shadowRadius: 5,
        zIndex: 60,
        gap: 6,
    },
    toastText: {
        color: '#f1f5f9',
        fontSize: 12,
        fontWeight: '600',
    },
    // Reading Comfort Button in Nav Pill
    navComfortButton: {
        marginLeft: 6,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.10)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Single Page Comfort Button
    singlePageComfortButton: {
        position: 'absolute',
        bottom: 24,
        alignSelf: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.90)',
        borderColor: 'rgba(148, 163, 184, 0.25)',
        borderWidth: 1,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        zIndex: 40,
        gap: 6,
    },
    singlePageComfortText: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '600',
    },
    // Settings Modal
    settingsModalContent: {
        width: '100%',
        maxWidth: 360,
        backgroundColor: '#1e293b',
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: '#334155',
        elevation: 16,
    },
    settingsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    settingsTitle: {
        fontSize: 17,
        fontWeight: 'bold',
        color: '#f8fafc',
    },
    settingsCloseButton: {
        padding: 4,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
    },
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#94a3b8',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 8,
    },
    modesRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 16,
    },
    modeCard: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 6,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderWidth: 1.5,
        borderColor: '#334155',
        alignItems: 'center',
    },
    modeCardActiveDay: {
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.14)',
    },
    modeCardActiveSepia: {
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
    },
    modeCardActiveNight: {
        borderColor: '#a855f7',
        backgroundColor: 'rgba(168, 85, 247, 0.16)',
    },
    modeCardTitle: {
        fontSize: 13,
        fontWeight: 'bold',
        color: '#f8fafc',
        marginTop: 6,
    },
    modeCardSub: {
        fontSize: 10,
        color: '#94a3b8',
        marginTop: 2,
    },
    dimRow: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 14,
    },
    dimPill: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderWidth: 1,
        borderColor: '#334155',
        alignItems: 'center',
    },
    dimPillActive: {
        backgroundColor: '#7c3aed',
        borderColor: '#c084fc',
    },
    dimPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#cbd5e1',
    },
    dimPillTextActive: {
        color: '#ffffff',
    },
    dimPillSubText: {
        fontSize: 9,
        color: '#94a3b8',
        marginTop: 1,
    },
    dimPillSubTextActive: {
        color: '#e9d5ff',
    },
    settingItemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.06)',
    },
    settingItemLeft: {
        flex: 1,
        paddingRight: 10,
    },
    settingItemTitle: {
        fontSize: 13,
        fontWeight: '600',
        color: '#f1f5f9',
    },
    settingItemDesc: {
        fontSize: 10.5,
        color: '#94a3b8',
        marginTop: 2,
    },
    toggleBadge: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    toggleBadgeActive: {
        backgroundColor: '#10b981',
    },
    toggleBadgeText: {
        fontSize: 11,
        fontWeight: 'bold',
        color: '#94a3b8',
    },
    toggleBadgeTextActive: {
        color: '#ffffff',
    },
    segmentRow: {
        flexDirection: 'row',
        backgroundColor: '#0f172a',
        borderRadius: 8,
        padding: 3,
        borderWidth: 1,
        borderColor: '#334155',
    },
    segmentButton: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 6,
    },
    segmentButtonActive: {
        backgroundColor: '#2563eb',
    },
    segmentText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#94a3b8',
    },
    segmentTextActive: {
        color: '#ffffff',
        fontWeight: 'bold',
    },
    doneButton: {
        marginTop: 14,
        backgroundColor: '#2563eb',
        paddingVertical: 11,
        borderRadius: 10,
        alignItems: 'center',
    },
    doneButtonText: {
        color: '#ffffff',
        fontWeight: 'bold',
        fontSize: 14,
    },
});
