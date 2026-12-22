import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const NIGHT_MODE_KEY = '@app_night_mode';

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
    toggleNightMode: () => {},
    colors: LIGHT_COLORS,
});

export function ThemeProvider({ children }) {
    const systemScheme = useColorScheme();
    const [overrideDark, setOverrideDark] = useState(null); // null = follow phone setting

    useEffect(() => {
        AsyncStorage.getItem(NIGHT_MODE_KEY)
            .then((val) => {
                if (val === 'true') setOverrideDark(true);
                else if (val === 'false') setOverrideDark(false);
            })
            .catch(() => {});
    }, []);

    const isDark = overrideDark !== null ? overrideDark : systemScheme === 'dark';

    const toggleNightMode = () => {
        const next = !isDark;
        setOverrideDark(next);
        AsyncStorage.setItem(NIGHT_MODE_KEY, String(next)).catch(() => {});
    };

    return (
        <ThemeContext.Provider value={{ isDark, toggleNightMode, colors: isDark ? DARK_COLORS : LIGHT_COLORS }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    return useContext(ThemeContext);
}
