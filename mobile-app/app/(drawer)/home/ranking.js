import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, Image, ActivityIndicator, RefreshControl } from 'react-native';
import { supabase } from '../../../lib/supabase';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../../context/ThemeContext';

export default function Ranking() {
    const { isDark, colors } = useTheme();
    const [leaders, setLeaders] = useState([]);
    const [currentUserRank, setCurrentUserRank] = useState(null);
    const [currentMemberId, setCurrentMemberId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        fetchLeaders();
    }, []);

    const fetchLeaders = async () => {
        try {
            // 1. Get current member ID
            let memberId = null;
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                let { data: memberData } = await supabase
                    .from('members')
                    .select('id, display_name, first_name, last_name')
                    .eq('auth_user_id', user.id)
                    .maybeSingle();

                if (!memberData && user.email) {
                    const { data: emailMember } = await supabase
                        .from('members')
                        .select('id, display_name, first_name, last_name')
                        .ilike('email', user.email.trim())
                        .maybeSingle();
                    memberData = emailMember;
                }

                if (memberData) {
                    memberId = memberData.id;
                    setCurrentMemberId(memberId);
                }
            }

            // 2. Fetch Leaderboard (All time)
            const { data, error } = await supabase.rpc('get_leaderboard', {
                p_time_filter: 'all_time',
                p_limit: 1000
            });

            if (error) throw error;
            const allLeaders = data || [];
            setLeaders(allLeaders.slice(0, 100)); // Show top 100

            // 3. Find current user's position
            if (memberId && allLeaders.length > 0) {
                const userRank = allLeaders.find(item => String(item.member_id) === String(memberId));
                if (userRank) {
                    setCurrentUserRank(userRank);
                } else {
                    setCurrentUserRank(null);
                }
            }

        } catch (error) {
            console.error('Leaderboard error:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        fetchLeaders();
    };

    const getRankIcon = (rankNumber) => {
        if (rankNumber === 1) return { name: 'trophy', color: '#F59E0B' }; // Gold
        if (rankNumber === 2) return { name: 'medal', color: '#94A3B8' }; // Silver
        if (rankNumber === 3) return { name: 'medal', color: '#B45309' }; // Bronze
        return null;
    };

    if (loading && !refreshing) {
        return (
            <View className="flex-1 justify-center items-center bg-gray-50">
                <ActivityIndicator size="large" color="#2563EB" />
            </View>
        );
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
            <StatusBar style={isDark ? 'light' : 'dark'} />

            <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 pt-4 pb-2">
                <View className="flex-row items-center mb-3">
                    <View className="w-12 h-12 bg-yellow-50 rounded-2xl items-center justify-center mr-3 border border-yellow-100">
                        <Ionicons name="trophy" size={24} color="#ca8a04" />
                    </View>
                    <View>
                        <Text style={{ color: colors.text }} className="text-xl font-bold">Overall Ranking</Text>
                        <Text className="text-sm text-blue-500">Top 100 students all-time</Text>
                    </View>
                </View>

                {/* Current User Rank Card */}
                {currentUserRank ? (
                    <View className="mb-2 p-3.5 bg-blue-600 rounded-xl flex-row items-center justify-between shadow-sm">
                        <View className="flex-row items-center">
                            <View className="w-9 h-9 rounded-full bg-white/20 items-center justify-center mr-3">
                                <Ionicons name="medal" size={20} color="#ffffff" />
                            </View>
                            <View>
                                <Text className="text-[10px] text-blue-100 font-bold uppercase tracking-wider">Your Position</Text>
                                <Text className="text-white font-black text-lg">Rank #{currentUserRank.rank}</Text>
                            </View>
                        </View>
                        <View className="items-end">
                            <Text className="text-[10px] text-blue-100 font-bold uppercase tracking-wider">Total Score</Text>
                            <Text className="text-white font-black text-lg">{currentUserRank.total_score} Pts</Text>
                        </View>
                    </View>
                ) : (
                    <View className="mb-2 p-3 bg-slate-50 border border-slate-200 rounded-xl flex-row items-center justify-between">
                        <View className="flex-row items-center">
                            <Ionicons name="information-circle-outline" size={18} color="#64748b" className="mr-2" />
                            <Text className="text-xs text-slate-600 font-medium ml-2">Complete tests to earn points and get ranked!</Text>
                        </View>
                    </View>
                )}

                {/* Table Header */}
                <View className="flex-row py-2 border-b-2 border-slate-100">
                    <Text className="w-14 text-center text-xs font-bold text-slate-500 uppercase">Rank</Text>
                    <Text className="flex-1 px-3 text-xs font-bold text-slate-500 uppercase">Student</Text>
                    <Text className="w-20 text-center text-xs font-bold text-slate-500 uppercase">Points</Text>
                </View>
            </View>

            {/* Leaderboard Section */}
            <View style={{ backgroundColor: colors.surface, flex: 1 }}>
                <FlatList
                    data={leaders}
                    renderItem={({ item, index }) => {
                        const rankNumber = item.rank || (index + 1);
                        const isTop3 = rankNumber <= 3;
                        const isMe = currentMemberId && String(item.member_id) === String(currentMemberId);
                        const icon = getRankIcon(rankNumber);

                        return (
                            <View
                                style={{
                                    borderBottomColor: colors.border,
                                    borderBottomWidth: 1,
                                    backgroundColor: isMe
                                        ? (isDark ? '#1e3a8a' : '#eff6ff')
                                        : (index % 2 === 0 ? colors.surface : colors.card),
                                }}
                                className={`flex-row items-center py-3 ${isMe ? 'border-l-4 border-l-blue-600' : ''}`}
                            >
                                <View className="w-14 items-center justify-center">
                                    {icon ? (
                                        <View className="flex-row items-center justify-center">
                                            <Ionicons name={icon.name} size={18} color={icon.color} />
                                            <Text className="font-bold text-yellow-600 text-sm ml-1">{rankNumber}</Text>
                                        </View>
                                    ) : (
                                        <Text className={`font-bold ${isMe ? 'text-blue-700 text-base' : 'text-slate-600 text-sm'}`}>
                                            {rankNumber}
                                        </Text>
                                    )}
                                </View>

                                <View className="flex-1 px-3 flex-row items-center">
                                    {item.photo_url ? (
                                        <Image
                                            source={{ uri: item.photo_url }}
                                            className="w-8 h-8 rounded-full bg-gray-200 mr-3"
                                        />
                                    ) : (
                                        <View className={`w-8 h-8 rounded-full items-center justify-center mr-3 ${isMe ? 'bg-blue-600' : 'bg-blue-100'}`}>
                                            <Text className={`font-bold text-xs ${isMe ? 'text-white' : 'text-blue-700'}`}>
                                                {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                                            </Text>
                                        </View>
                                    )}
                                    <View className="flex-1 flex-row items-center">
                                        <Text style={{ color: isMe ? (isDark ? '#ffffff' : '#1e3a8a') : colors.text }} className={`font-semibold text-sm ${isMe ? 'font-bold' : ''}`} numberOfLines={1}>
                                            {item.name || 'Unknown User'}
                                        </Text>
                                        {isMe && (
                                            <View className="ml-2 px-1.5 py-0.5 rounded bg-blue-600">
                                                <Text className="text-[9px] font-black text-white">YOU</Text>
                                            </View>
                                        )}
                                    </View>
                                </View>

                                <Text className={`w-20 text-center font-black text-sm ${isMe ? 'text-blue-700 text-base' : 'text-blue-600'}`}>
                                    {item.total_score}
                                </Text>
                            </View>
                        );
                    }}
                    keyExtractor={(item, index) => `${item.member_id || index}-${index}`}
                    contentContainerStyle={{ paddingBottom: 40 }}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
                    ListEmptyComponent={
                        <View className="items-center justify-center py-20 px-8">
                            <Ionicons name="ribbon-outline" size={64} color="#cbd5e1" />
                            <Text className="text-slate-500 mt-4 font-medium text-center">No rankings available yet.</Text>
                            <Text className="text-slate-400 text-xs mt-1 text-center">Complete courses and exams to earn points!</Text>
                        </View>
                    }
                />
            </View>
        </SafeAreaView>
    );
}
