import React, { createContext, useContext, useState, useEffect } from 'react';
import { Appearance, AppState, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_MODE_KEY = '@app_theme_mode'; // 'system' | 'light' | 'dark'

const LIGHT_COLORS = {
    bg: '#f9fafb',
    surface: '#ffffff',
    card: '#ffffff',
    subtle: '#f1f5f9',
    border: '#e5e7eb',
    text: '#0f172a',
    subtext: '#475569',
    muted: '#94a3b8',
};

const DARK_COLORS = {
    bg: '#020617',
    surface: '#0f172a',
    card: '#1e293b',
    subtle: '#1e293b',
    border: '#475569',
    text: '#f8fafc',
    subtext: '#cbd5e1',
    muted: '#94a3b8',
};

const ThemeContext = createContext({
    isDark: false,
    themeMode: 'system',
    toggleNightMode: () => {},
    resetToSystemTheme: () => {},
    colors: LIGHT_COLORS,
});

export function ThemeProvider({ children }) {
    const hookScheme = useColorScheme();
    const [systemScheme, setSystemScheme] = useState(() => Appearance.getColorScheme() || hookScheme || 'light');
    const [themeMode, setThemeMode] = useState('system'); // 'system' | 'light' | 'dark'

    useEffect(() => {
        if (hookScheme) {
            setSystemScheme(hookScheme);
        }
    }, [hookScheme]);

    useEffect(() => {
        const sub = Appearance.addChangeListener(({ colorScheme }) => {
            if (colorScheme) setSystemScheme(colorScheme);
        });
        const appSub = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                const current = Appearance.getColorScheme();
                if (current) setSystemScheme(current);
            }
        });
        return () => {
            sub?.remove?.();
            appSub?.remove?.();
        };
    }, []);

    useEffect(() => {
        AsyncStorage.getItem(THEME_MODE_KEY)
            .then((val) => {
                if (val === 'light' || val === 'dark' || val === 'system') {
                    setThemeMode(val);
                }
            })
            .catch(() => {});
    }, []);

    const isDark = themeMode === 'system' ? systemScheme === 'dark' : themeMode === 'dark';

    const toggleNightMode = () => {
        const nextMode = isDark ? 'light' : 'dark';
        setThemeMode(nextMode);
        AsyncStorage.setItem(THEME_MODE_KEY, nextMode).catch(() => {});
    };

    const resetToSystemTheme = () => {
        setThemeMode('system');
        AsyncStorage.setItem(THEME_MODE_KEY, 'system').catch(() => {});
    };

    return (
        <ThemeContext.Provider
            value={{
                isDark,
                themeMode,
                toggleNightMode,
                resetToSystemTheme,
                colors: isDark ? DARK_COLORS : LIGHT_COLORS,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    return useContext(ThemeContext);
}
