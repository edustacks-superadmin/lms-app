import { supabase } from '../supabaseClient';

// Get device information for web
export const getDeviceInfo = () => {
    try {
        const userAgent = navigator.userAgent;
        let os = 'Unknown';
        let osVersion = '';
        let browser = 'Unknown';
        let browserVersion = '';
        let deviceType = 'Desktop';

        // Detect OS
        if (userAgent.includes('Windows')) {
            os = 'Windows';
            const match = userAgent.match(/Windows NT (\d+\.\d+)/);
            osVersion = match ? match[1] : '';
        } else if (userAgent.includes('Mac OS')) {
            os = 'macOS';
            const match = userAgent.match(/Mac OS X ([\d_]+)/);
            osVersion = match ? match[1].replace(/_/g, '.') : '';
        } else if (userAgent.includes('Linux')) {
            os = 'Linux';
        } else if (userAgent.includes('Android')) {
            os = 'Android';
            deviceType = 'Mobile';
            const match = userAgent.match(/Android ([\d.]+)/);
            osVersion = match ? match[1] : '';
        } else if (userAgent.includes('iPhone') || userAgent.includes('iPad')) {
            os = 'iOS';
            deviceType = userAgent.includes('iPad') ? 'Tablet' : 'Mobile';
            const match = userAgent.match(/OS ([\d_]+)/);
            osVersion = match ? match[1].replace(/_/g, '.') : '';
        }

        // Detect Browser
        if (userAgent.includes('Chrome') && !userAgent.includes('Edg')) {
            browser = 'Chrome';
            const match = userAgent.match(/Chrome\/([\d.]+)/);
            browserVersion = match ? match[1] : '';
        } else if (userAgent.includes('Firefox')) {
            browser = 'Firefox';
            const match = userAgent.match(/Firefox\/([\d.]+)/);
            browserVersion = match ? match[1] : '';
        } else if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) {
            browser = 'Safari';
            const match = userAgent.match(/Version\/([\d.]+)/);
            browserVersion = match ? match[1] : '';
        } else if (userAgent.includes('Edg')) {
            browser = 'Edge';
            const match = userAgent.match(/Edg\/([\d.]+)/);
            browserVersion = match ? match[1] : '';
        }

        return {
            brand: browser,
            model: deviceType,
            systemName: os,
            systemVersion: osVersion,
            browserName: browser,
            browserVersion: browserVersion,
            deviceType: deviceType,
        };
    } catch (error) {
        console.error('Error getting device info:', error);
        return null;
    }
};

// Get IP address and location (with short timeout so login never stalls)
export const getIPInfo = async () => {
    try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 1500) : null;
        const response = await fetch('https://ipapi.co/json/', {
            headers: { 'Accept': 'application/json' },
            ...(controller ? { signal: controller.signal } : {})
        });
        if (timer) clearTimeout(timer);

        if (!response.ok) {
            throw new Error('API request failed');
        }

        const data = await response.json();

        return {
            ip: data.ip || 'Unknown',
            city: data.city || null,
            region: data.region || null,
            country: data.country_name || null,
            country_code: data.country_code || null,
        };
    } catch (error) {
        return { ip: 'Unknown', city: null, region: null, country: null, country_code: null };
    }
};

// Fetch user sessions (deduplicated by device - keeps only latest per device)
export const getUserSessions = async () => {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return [];

        const { data, error } = await supabase
            .from('user_sessions')
            .select('*')
            .eq('user_id', user.id)
            .order('last_active', { ascending: false });

        if (error) throw error;

        // Deduplicate by device_name - keep only the latest session per device
        const deviceMap = new Map();
        (data || []).forEach(session => {
            const deviceKey = session.device_name || 'Unknown Device';
            // Only keep the first (most recent due to ordering) session for each device
            if (!deviceMap.has(deviceKey)) {
                deviceMap.set(deviceKey, session);
            }
        });

        return Array.from(deviceMap.values());
    } catch (error) {
        console.error('Error fetching sessions:', error);
        return [];
    }
};

// Logout from all devices
export const logoutAllDevices = async () => {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;

        const { error } = await supabase
            .from('user_sessions')
            .delete()
            .eq('user_id', user.id);

        if (error) throw error;

        await supabase.auth.signOut();
        return true;
    } catch (error) {
        console.error('Error logging out all devices:', error);
        return false;
    }
};

// Delete a specific session
export const deleteSession = async (sessionId) => {
    try {
        if (typeof window !== 'undefined' && localStorage.getItem('web_active_session_id') === String(sessionId)) {
            localStorage.removeItem('web_active_session_id');
        }
        const { error } = await supabase
            .from('user_sessions')
            .delete()
            .eq('id', sessionId);

        if (error) throw error;
        return true;
    } catch (error) {
        console.error('Error deleting session:', error);
        return false;
    }
};

// Record a web/desktop session on explicit login and mark other sessions as not current
export const recordWebSession = async (userId) => {
    try {
        if (!userId || typeof window === 'undefined') return null;

        // Clear any stale session ID before invalidating old rows so concurrent validity checks don't false-positive
        localStorage.removeItem('web_active_session_id');

        const deviceInfo = getDeviceInfo();
        const isElectron = navigator.userAgent.toLowerCase().includes('electron');
        const browserName = isElectron ? 'Desktop App' : (deviceInfo?.browserName || 'Web Browser');
        const deviceName = isElectron
            ? `Desktop App (${deviceInfo?.systemName || 'Windows'})`
            : `${deviceInfo?.brand || 'Browser'} ${deviceInfo?.model || 'Desktop'}`;

        // Mark all other sessions for this user as not current
        await supabase
            .from('user_sessions')
            .update({ is_current: false })
            .eq('user_id', userId);

        let ipInfo = { ip: 'Unknown', city: null, region: null, country: null, country_code: null };
        try {
            ipInfo = await getIPInfo();
        } catch {}

        const sessionData = {
            user_id: userId,
            device_info: deviceInfo,
            ip_address: ipInfo.ip,
            device_name: deviceName,
            os_name: deviceInfo?.systemName || 'Unknown',
            os_version: deviceInfo?.systemVersion || '',
            browser_name: browserName,
            location: {
                city: ipInfo.city,
                region: ipInfo.region,
                country: ipInfo.country,
                country_code: ipInfo.country_code,
            },
            is_current: true,
            login_time: new Date().toISOString(),
            last_active: new Date().toISOString(),
        };

        const { data, error } = await supabase
            .from('user_sessions')
            .insert([sessionData])
            .select('id')
            .single();

        if (error) throw error;
        if (data?.id) {
            localStorage.setItem('web_active_session_id', String(data.id));
        }
        return data;
    } catch (error) {
        console.error('Error recording web session:', error);
        return null;
    }
};

// Check whether this web/desktop session is still current (Single device policy)
export const checkWebSessionValidity = async (userId) => {
    try {
        if (!userId || typeof window === 'undefined') return true;

        const savedSessionId = localStorage.getItem('web_active_session_id');
        if (savedSessionId) {
            const { data: session, error } = await supabase
                .from('user_sessions')
                .select('is_current')
                .eq('id', savedSessionId)
                .maybeSingle();

            if (!error && session) {
                return session.is_current !== false;
            }
        }

        // Fallback for pre-existing desktop sessions without web_active_session_id:
        // If the most recent active session is Mobile App, this desktop session has been superseded
        const { data: latest, error: latestErr } = await supabase
            .from('user_sessions')
            .select('is_current, browser_name')
            .eq('user_id', userId)
            .eq('is_current', true)
            .order('login_time', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (!latestErr && latest && latest.browser_name === 'Mobile App') {
            return false;
        }

        return true;
    } catch (error) {
        console.error('Error checking web session validity:', error);
        return true;
    }
};
