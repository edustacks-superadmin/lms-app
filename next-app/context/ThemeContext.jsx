'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { usePathname } from 'next/navigation';

const ThemeContext = createContext({
    theme: 'light',
    isDark: false,
    toggleTheme: () => {},
    setTheme: () => {},
});

const STORAGE_KEY = 'student_theme';

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }) {
    const pathname = usePathname();
    const [theme, setThemeState] = useState('light');

    // Load saved student theme preference on mount
    useEffect(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved === 'dark' || saved === 'light') {
                setThemeState(saved);
            }
        } catch {}
    }, []);

    // Scope .dark strictly to /student/* routes (never affect Admin or Public pages)
    const isStudentRoute = Boolean(pathname?.startsWith('/student'));
    const isDark = isStudentRoute && theme === 'dark';

    useEffect(() => {
        if (typeof document === 'undefined') return;
        const root = document.documentElement;
        if (isDark) {
            root.classList.add('dark');
            root.style.colorScheme = 'dark';
        } else {
            root.classList.remove('dark');
            root.style.colorScheme = 'light';
        }
    }, [isDark]);

    const setTheme = useCallback((nextTheme) => {
        const normalized = nextTheme === 'dark' ? 'dark' : 'light';
        setThemeState(normalized);
        try {
            localStorage.setItem(STORAGE_KEY, normalized);
        } catch {}
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
    }, [theme, setTheme]);

    return (
        <ThemeContext.Provider value={{ theme, isDark, toggleTheme, setTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}
