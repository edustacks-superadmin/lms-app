import React, { forwardRef, useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { ORG_CONFIG } from '../config/organization';

const KEEP_AWAKE_TAG = 'lms-video-player';

const CustomVideoPlayer = forwardRef(({ source, style, ...props }, ref) => {
    const videoUrl = typeof source === 'string' ? source : source?.uri;

    useEffect(() => {
        return () => {
            deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
            ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
        };
    }, [videoUrl]);

    if (!videoUrl) {
        return (
            <View style={[styles.container, style, styles.center]}>
                <ActivityIndicator size="large" color="white" />
            </View>
        );
    }

    const isYouTube = videoUrl.includes('youtube.com') || videoUrl.includes('youtu.be');

    let htmlContent;

    if (isYouTube) {
        // Extract YouTube ID
        let videoId = '';
        if (videoUrl.includes('youtu.be')) {
            videoId = videoUrl.split('youtu.be/')[1].split('?')[0];
        } else if (videoUrl.includes('v=')) {
            videoId = videoUrl.split('v=')[1].split('&')[0];
        } else if (videoUrl.includes('embed/')) {
            videoId = videoUrl.split('embed/')[1].split('?')[0];
        }

        htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
                <style>
                    body { margin: 0; background-color: black; display: flex; justify-content: center; align-items: center; height: 100vh; overflow: hidden; }
                    iframe { width: 100%; height: 100%; border: none; }
                </style>
            </head>
            <body>
                <div id="player"></div>
                <script>
                    var tag = document.createElement('script');
                    tag.src = "https://www.youtube.com/iframe_api";
                    var firstScriptTag = document.getElementsByTagName('script')[0];
                    firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

                    var player;
                    function onYouTubeIframeAPIReady() {
                        player = new YT.Player('player', {
                            height: '100%',
                            width: '100%',
                            videoId: '${videoId}',
                            events: {
                                'onReady': onPlayerReady,
                                'onStateChange': onPlayerStateChange
                            },
                            playerVars: {
                                'playsinline': 1,
                                'autoplay': 0,
                                'controls': 1,
                                'rel': 0,
                                'modestbranding': 1,
                                'origin': '${ORG_CONFIG.webUrl}'
                            }
                        });
                    }

                    function onPlayerReady(event) {
                        // event.target.playVideo();
                        if (${props.initialTime || 0} > 0) {
                            event.target.seekTo(${props.initialTime}, true);
                        }
                    }

                    function onPlayerStateChange(event) {
                        if (event.data == YT.PlayerState.PLAYING) {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'play' }));
                            startProgressTracking();
                        } else if (event.data == YT.PlayerState.PAUSED) {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pause' }));
                            stopProgressTracking();
                        } else if (event.data == YT.PlayerState.ENDED) {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ended' }));
                            stopProgressTracking();
                        } else {
                            stopProgressTracking();
                        }
                    }

                    var progressInterval;
                    function startProgressTracking() {
                        stopProgressTracking();
                        progressInterval = setInterval(function() {
                            if(player && player.getCurrentTime) {
                                window.ReactNativeWebView.postMessage(JSON.stringify({ 
                                    type: 'timeUpdate', 
                                    currentTime: player.getCurrentTime(),
                                    duration: player.getDuration() 
                                }));
                            }
                        }, 1000);
                    }

                    function stopProgressTracking() {
                        if (progressInterval) clearInterval(progressInterval);
                    }

                    window.__lmsSeekBy = function(delta) {
                        if (player && player.getCurrentTime && player.seekTo) {
                            player.seekTo(Math.max(0, player.getCurrentTime() + delta), true);
                        }
                    };
                    window.__lmsSeekTo = function(sec) {
                        if (player && player.seekTo) {
                            player.seekTo(Math.max(0, Number(sec) || 0), true);
                            if (player.playVideo) player.playVideo();
                        }
                    };
                    window.__lmsSetRate = function(rate) {
                        if (player && player.setPlaybackRate) {
                            player.setPlaybackRate(rate);
                        }
                    };
                </script>
            </body>
            </html>
        `;
    } else {
        // Standard HTML5 Video (with Pinch-to-Zoom, Pan & 1x/1.5x/2x Zoom Pill)
        htmlContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
                <style>
                    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
                    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background-color: black; overflow: hidden; }
                    #viewport {
                        position: relative; width: 100vw; height: 100vh;
                        display: flex; justify-content: center; align-items: center;
                        overflow: hidden; touch-action: none;
                    }
                    #zoomStage {
                        width: 100%; height: 100%;
                        display: flex; justify-content: center; align-items: center;
                        transform-origin: center center;
                        will-change: transform;
                        transition: transform 0.12s ease-out;
                    }
                    #zoomStage.dragging { transition: none; }
                    video { width: 100%; height: 100%; max-height: 100vh; object-fit: contain; outline: none; }
                    video::-webkit-media-controls-fullscreen-button { display: none !important; }
                    video::-webkit-media-controls-overlay-play-button { display: none !important; }
                    #centerPlayBtn {
                        position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
                        width: 56px; height: 56px; border-radius: 50%;
                        background: rgba(15, 23, 42, 0.72);
                        color: #ffffff;
                        border: 1.5px solid rgba(255, 255, 255, 0.35);
                        font-size: 22px; line-height: 1;
                        display: flex; align-items: center; justify-content: center;
                        z-index: 45; cursor: pointer;
                        backdrop-filter: blur(4px);
                        transition: opacity 0.25s ease;
                    }
                    #centerPlayBtn.hud-hidden { opacity: 0; pointer-events: none; }
                    #viewport:fullscreen, #viewport:-webkit-full-screen {
                        width: 100vw !important; height: 100vh !important; background: black !important;
                    }
                    .zoom-hud {
                        position: absolute; top: 10px; right: 10px; z-index: 50;
                        display: flex; align-items: center; gap: 6px;
                        transition: opacity 0.25s ease;
                    }
                    #viewport:fullscreen .zoom-hud, #viewport:-webkit-full-screen .zoom-hud {
                        top: 12px; right: 14px;
                    }
                    .zoom-hud.hud-hidden { opacity: 0; pointer-events: none; }
                    .seek-flash {
                        position: absolute; top: 50%; transform: translateY(-50%);
                        background: rgba(15, 23, 42, 0.78); color: #fff;
                        padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 800;
                        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
                        pointer-events: none; opacity: 0; transition: opacity 0.2s ease; z-index: 60;
                    }
                    .seek-flash.left { left: 14%; }
                    .seek-flash.right { right: 14%; }
                    .seek-flash.show { opacity: 1; }
                    .zoom-btn {
                        background: rgba(15, 23, 42, 0.65);
                        color: #f8fafc;
                        border: 1px solid rgba(255, 255, 255, 0.25);
                        border-radius: 999px;
                        padding: 4px 10px;
                        font-size: 12px;
                        font-weight: 700;
                        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
                        backdrop-filter: blur(4px);
                        cursor: pointer;
                    }
                    .zoom-btn.active {
                        background: rgba(245, 158, 11, 0.92);
                        color: #0f172a;
                        border-color: #fbbf24;
                    }
                    .fs-icon-btn {
                        background: rgba(15, 23, 42, 0.65);
                        border: 1px solid rgba(255, 255, 255, 0.25);
                        border-radius: 999px;
                        color: #ffffff;
                        font-size: 16px;
                        line-height: 1;
                        padding: 5px 10px;
                        cursor: pointer;
                        backdrop-filter: blur(4px);
                    }
                    .error-msg { color: white; position: absolute; top: 10px; left: 10px; z-index: 100; font-family: sans-serif; }
                </style>
            </head>
            <body>
                <div id="viewport">
                    <div id="zoomHud" class="zoom-hud">
                        <button id="zoomToggleBtn" class="zoom-btn" type="button" style="display:none;">1x</button>
                        <button id="zoomResetBtn" class="zoom-btn" type="button" style="display:none;">Reset</button>
                        <button id="fsToggleBtn" class="fs-icon-btn" type="button" aria-label="Fullscreen">⛶</button>
                    </div>
                    <button id="centerPlayBtn" type="button" aria-label="Play or Pause">⏸</button>
                    <div id="flashLeft" class="seek-flash left">« 10s</div>
                    <div id="flashRight" class="seek-flash right">10s »</div>
                    <div id="zoomStage">
                        <video
                            controls
                            autoplay
                            playsinline
                            preload="auto"
                            controlsList="nodownload nofullscreen"
                            onerror="handleVideoError(this)"
                        >
                            <source src="${videoUrl}" type="video/mp4">
                            <source src="${videoUrl}" type="video/webm">
                            <source src="${videoUrl}" type="application/x-mpegURL">
                            Your browser does not support the video tag.
                        </video>
                    </div>
                </div>
                <script>
                    function handleVideoError(v) {
                        var err = v.error;
                        var code = err ? err.code : 0;
                        var msg = err ? err.message : 'Unknown error';
                        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', error: 'Video Error ' + code + ': ' + msg + ' | URL: ' + v.currentSrc }));
                    }

                    (function() {
                        var video = document.querySelector('video');
                        var viewport = document.getElementById('viewport');
                        var stage = document.getElementById('zoomStage');
                        var zoomHud = document.getElementById('zoomHud');
                        var centerPlayBtn = document.getElementById('centerPlayBtn');
                        var zoomBtn = document.getElementById('zoomToggleBtn');
                        var resetBtn = document.getElementById('zoomResetBtn');
                        var fsBtn = document.getElementById('fsToggleBtn');
                        var flashLeft = document.getElementById('flashLeft');
                        var flashRight = document.getElementById('flashRight');

                        function syncPlayBtn() {
                            centerPlayBtn.textContent = video.paused ? '▶' : '⏸';
                        }
                        centerPlayBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            if (video.paused) video.play(); else video.pause();
                            syncPlayBtn();
                            showHud();
                        });
                        video.addEventListener('play', syncPlayBtn);
                        video.addEventListener('pause', function() { syncPlayBtn(); showHud(); });

                        var hudTimer = null;
                        function showHud() {
                            zoomHud.classList.remove('hud-hidden');
                            centerPlayBtn.classList.remove('hud-hidden');
                            if (hudTimer) clearTimeout(hudTimer);
                            if (!video.paused) {
                                hudTimer = setTimeout(function() {
                                    centerPlayBtn.classList.add('hud-hidden');
                                    if (scale <= 1.02) zoomHud.classList.add('hud-hidden');
                                }, 2500);
                            }
                        }
                        syncPlayBtn();
                        showHud();

                        function isFs() {
                            return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
                        }
                        function syncFsBtn() {
                            var fs = isFs();
                            fsBtn.textContent = fs ? '✕' : '⛶';
                            fsBtn.setAttribute('aria-label', fs ? 'Exit Fullscreen' : 'Fullscreen');
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'fullscreenChange', isFullscreen: fs }));
                            showHud();
                            setTimeout(applyTransform, 100);
                        }
                        function toggleFullscreen() {
                            if (isFs()) {
                                (document.exitFullscreen || document.webkitExitFullscreen || function(){}).call(document);
                            } else {
                                var req = viewport.requestFullscreen || viewport.webkitRequestFullscreen;
                                if (req) req.call(viewport);
                            }
                        }
                        fsBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            toggleFullscreen();
                        });
                        document.addEventListener('fullscreenchange', syncFsBtn);
                        document.addEventListener('webkitfullscreenchange', syncFsBtn);

                        video.addEventListener('loadedmetadata', function() {
                            if (${props.initialTime || 0} > 0) {
                                video.currentTime = ${props.initialTime};
                            }
                        });
                        video.addEventListener('play', function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'play' }));
                        });
                        video.addEventListener('playing', function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'play' }));
                        });
                        video.addEventListener('pause', function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pause' }));
                        });
                        video.addEventListener('timeupdate', function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({
                                type: 'timeUpdate',
                                currentTime: video.currentTime,
                                duration: video.duration
                            }));
                        });
                        video.addEventListener('ended', function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ended' }));
                        });

                        // Zoom & Pan State
                        var scale = 1, tx = 0, ty = 0;
                        var MIN_SCALE = 1, MAX_SCALE = 3;
                        var presets = [1, 1.5, 2];

                        function clampPan() {
                            if (scale <= 1.01) { tx = 0; ty = 0; return; }
                            var maxX = (viewport.clientWidth * (scale - 1)) / 2;
                            var maxY = (viewport.clientHeight * (scale - 1)) / 2;
                            tx = Math.max(-maxX, Math.min(maxX, tx));
                            ty = Math.max(-maxY, Math.min(maxY, ty));
                        }

                        function applyTransform() {
                            clampPan();
                            stage.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';
                            var label = (Math.round(scale * 100) / 100) + 'x';
                            zoomBtn.textContent = label;
                            if (scale > 1.02) {
                                zoomBtn.style.display = 'inline-block';
                                zoomBtn.classList.add('active');
                                resetBtn.style.display = 'inline-block';
                            } else {
                                zoomBtn.style.display = 'none';
                                zoomBtn.classList.remove('active');
                                resetBtn.style.display = 'none';
                            }
                        }

                        function setZoom(nextScale) {
                            scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextScale));
                            if (scale <= 1.02) { scale = 1; tx = 0; ty = 0; }
                            applyTransform();
                        }

                        zoomBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            var idx = presets.findIndex(function(p) { return Math.abs(p - scale) < 0.15; });
                            var next = presets[(idx + 1) % presets.length];
                            setZoom(next);
                        });
                        resetBtn.addEventListener('click', function(e) {
                            e.stopPropagation();
                            setZoom(1);
                        });

                        // 2-finger pinch & 1-finger pan (when zoomed)
                        var mode = null; // 'pinch' | 'pan'
                        var startDist = 0, startScale = 1;
                        var startX = 0, startY = 0, startTx = 0, startTy = 0;

                        function dist(t1, t2) {
                            var dx = t1.clientX - t2.clientX;
                            var dy = t1.clientY - t2.clientY;
                            return Math.sqrt(dx * dx + dy * dy);
                        }

                        stage.addEventListener('touchstart', function(e) {
                            if (e.touches.length === 2) {
                                mode = 'pinch';
                                stage.classList.add('dragging');
                                startDist = dist(e.touches[0], e.touches[1]);
                                startScale = scale;
                                e.preventDefault();
                            } else if (e.touches.length === 1 && scale > 1.02) {
                                mode = 'pan';
                                stage.classList.add('dragging');
                                startX = e.touches[0].clientX;
                                startY = e.touches[0].clientY;
                                startTx = tx;
                                startTy = ty;
                            }
                        }, { passive: false });

                        stage.addEventListener('touchmove', function(e) {
                            if (mode === 'pinch' && e.touches.length === 2) {
                                var d = dist(e.touches[0], e.touches[1]);
                                if (startDist > 0) {
                                    scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, startScale * (d / startDist)));
                                    applyTransform();
                                }
                                e.preventDefault();
                            } else if (mode === 'pan' && e.touches.length === 1 && scale > 1.02) {
                                tx = startTx + (e.touches[0].clientX - startX);
                                ty = startTy + (e.touches[0].clientY - startY);
                                applyTransform();
                                e.preventDefault();
                            }
                        }, { passive: false });

                        stage.addEventListener('touchend', function(e) {
                            if (e.touches.length < 2 && mode === 'pinch') {
                                stage.classList.remove('dragging');
                                mode = null;
                                if (scale <= 1.05) setZoom(1);
                                showHud();
                            } else if (e.touches.length === 0 && mode === 'pan') {
                                stage.classList.remove('dragging');
                                mode = null;
                                showHud();
                            }
                        });

                        // Single tap anywhere on viewport immediately shows Fullscreen + Play/Pause;
                        // Double-tap left/right 35% seeks -10s / +10s
                        var lastTapTime = 0, lastTapX = 0;
                        viewport.addEventListener('touchend', function(e) {
                            if (e.target && (e.target.closest('#zoomHud') || e.target.closest('#centerPlayBtn'))) return;
                            if (e.changedTouches && e.changedTouches.length === 1 && mode !== 'pinch' && mode !== 'pan') {
                                showHud();
                                var t = e.changedTouches[0];
                                var rect = viewport.getBoundingClientRect();
                                // Ignore taps on native bottom control bar (bottom 48px)
                                if (t.clientY > rect.bottom - 48) return;
                                var now = Date.now();
                                var w = viewport.clientWidth || 360;
                                var x = t.clientX || 0;
                                if (now - lastTapTime < 280 && Math.abs(x - lastTapX) < 70) {
                                    if (x < w * 0.35) {
                                        window.__lmsSeekBy(-10);
                                        flashLeft.classList.add('show');
                                        setTimeout(function() { flashLeft.classList.remove('show'); }, 550);
                                    } else if (x > w * 0.65) {
                                        window.__lmsSeekBy(10);
                                        flashRight.classList.add('show');
                                        setTimeout(function() { flashRight.classList.remove('show'); }, 550);
                                    }
                                    lastTapTime = 0;
                                } else {
                                    lastTapTime = now;
                                    lastTapX = x;
                                }
                            }
                        }, { capture: true, passive: true });
                        viewport.addEventListener('click', function() {
                            showHud();
                        }, true);

                        window.__lmsSeekBy = function(delta) {
                            if (video && !isNaN(video.currentTime)) {
                                video.currentTime = Math.max(0, Math.min(video.duration || 1e9, video.currentTime + delta));
                            }
                        };
                        window.__lmsSeekTo = function(sec) {
                            if (video) {
                                video.currentTime = Math.max(0, Math.min(video.duration || 1e9, Number(sec) || 0));
                                if (video.paused) video.play().catch(() => {});
                            }
                        };
                        window.__lmsSetRate = function(rate) {
                            if (video) {
                                video.playbackRate = rate;
                            }
                        };
                        window.__lmsSetZoom = function(z) {
                            setZoom(Number(z) || 1);
                            showHud();
                        };
                        window.__lmsCycleZoom = function() {
                            zoomBtn.click();
                            showHud();
                        };
                        window.__lmsToggleFullscreen = function() {
                            toggleFullscreen();
                        };
                    })();
                </script>
            </body>
            </html>
        `;
    }

    const injectedJavaScript = `true;`;

    const handleMessage = (event) => {
        if (!event.nativeEvent.data) return;
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'play') {
                activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
                if (props.onPlay) props.onPlay();
            }
            if (data.type === 'pause') {
                deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
            }
            if (data.type === 'timeUpdate' && props.onTimeUpdate) props.onTimeUpdate(data);
            if (data.type === 'ended') {
                deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
                if (props.onEnded) props.onEnded();
            }
            if (data.type === 'fullscreenChange') {
                if (data.isFullscreen) {
                    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
                } else {
                    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
                }
            }
            if (data.type === 'rateChange' && props.onRateChange) {
                props.onRateChange(data.rate);
            }
            if (data.type === 'error') {
                deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
                if (props.onError) props.onError(data.error);
            }
        } catch (e) {
            console.error('Error parsing webview message:', e);
        }
    };

    return (
        <View style={[styles.container, style]}>
            <WebView
                ref={ref}
                originWhitelist={['*']}
                source={{ html: htmlContent, baseUrl: ORG_CONFIG.webUrl }}
                style={{ flex: 1, backgroundColor: 'black' }}
                allowsFullscreenVideo={true}
                mediaPlaybackRequiresUserAction={false}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                startInLoadingState={true}
                injectedJavaScript={injectedJavaScript}
                onMessage={handleMessage}
                renderLoading={() => (
                    <View style={[styles.container, styles.center, { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }]}>
                        <ActivityIndicator size="large" color="white" />
                    </View>
                )}
            />
        </View>
    );
});

export default CustomVideoPlayer;

const styles = StyleSheet.create({
    container: {
        backgroundColor: 'black',
        overflow: 'hidden',
    },
    center: {
        justifyContent: 'center',
        alignItems: 'center',
    },
});
