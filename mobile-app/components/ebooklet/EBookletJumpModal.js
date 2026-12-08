import React, { useState, useMemo } from 'react';
import {
    Modal,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

export default function EBookletJumpModal({
    visible,
    onClose,
    totalCount = 0,
    currentPage = 1,
    totalPages = 1,
    pageSize = 20,
    onJumpToIndex,
    onJumpToPage,
    onChangePageSize,
}) {
    const [inputVal, setInputVal] = useState('');

    const pageMilestones = useMemo(() => {
        if (totalPages <= 1) return [];
        if (totalPages <= 6) {
            return Array.from({ length: totalPages }, (_, i) => i + 1);
        }
        const step = Math.max(1, Math.floor(totalPages / 5));
        const list = [1];
        for (let p = step; p < totalPages; p += step) {
            if (!list.includes(p)) list.push(p);
        }
        if (!list.includes(totalPages)) list.push(totalPages);
        return list.slice(0, 7);
    }, [totalPages]);

    const quickMilestones = useMemo(() => {
        if (totalCount <= 1) return [];
        const step = totalCount > 500 ? 200 : totalCount > 200 ? 100 : 25;
        const list = [1];
        for (let n = step; n < totalCount; n += step) {
            list.push(n);
        }
        if (list[list.length - 1] !== totalCount) {
            list.push(totalCount);
        }
        return list.slice(0, 8);
    }, [totalCount]);

    const handleGo = () => {
        const num = parseInt(inputVal, 10);
        if (isNaN(num) || totalCount === 0) return;
        const clampedIdx = Math.max(0, Math.min(num - 1, totalCount - 1));
        onJumpToIndex?.(clampedIdx);
        setInputVal('');
        onClose();
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <View
                style={{
                    flex: 1,
                    backgroundColor: 'rgba(15,23,42,0.55)',
                    justifyContent: 'center',
                    paddingHorizontal: 20,
                }}
            >
                <Pressable style={{ position: 'absolute', inset: 0 }} onPress={onClose} />
                <View
                    style={{
                        backgroundColor: '#ffffff',
                        borderRadius: 20,
                        padding: 18,
                    }}
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: 12,
                        }}
                    >
                        <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>
                            Jump to Question or Page
                        </Text>
                        <TouchableOpacity onPress={onClose}>
                            <Ionicons name="close" size={20} color="#64748b" />
                        </TouchableOpacity>
                    </View>

                    <Text style={{ fontSize: 12.5, color: '#64748b', marginBottom: 10 }}>
                        Enter a question number between 1 and {totalCount}
                    </Text>

                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                        <TextInput
                            value={inputVal}
                            onChangeText={setInputVal}
                            keyboardType="number-pad"
                            placeholder={`1 - ${totalCount}`}
                            placeholderTextColor="#94a3b8"
                            autoFocus
                            onSubmitEditing={handleGo}
                            style={{
                                flex: 1,
                                height: 44,
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                paddingHorizontal: 14,
                                fontSize: 15,
                                fontWeight: '700',
                                color: '#0f172a',
                            }}
                        />
                        <TouchableOpacity
                            onPress={handleGo}
                            style={{
                                height: 44,
                                paddingHorizontal: 18,
                                borderRadius: 12,
                                backgroundColor: '#4f46e5',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 14 }}>
                                Go
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {quickMilestones.length > 0 && (
                        <>
                            <Text
                                style={{
                                    fontSize: 11,
                                    fontWeight: '800',
                                    color: '#64748b',
                                    textTransform: 'uppercase',
                                    marginBottom: 8,
                                }}
                            >
                                Quick Jump (Questions)
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                {quickMilestones.map((num) => (
                                    <TouchableOpacity
                                        key={num}
                                        onPress={() => {
                                            onJumpToIndex?.(num - 1);
                                            setInputVal('');
                                            onClose();
                                        }}
                                        style={{
                                            paddingHorizontal: 12,
                                            paddingVertical: 7,
                                            borderRadius: 10,
                                            backgroundColor: '#f1f5f9',
                                            borderWidth: 1,
                                            borderColor: '#e2e8f0',
                                        }}
                                    >
                                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#334155' }}>
                                            Q{num}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </>
                    )}

                    {pageMilestones.length > 0 && (
                        <View style={{ marginTop: 14 }}>
                            <Text
                                style={{
                                    fontSize: 11,
                                    fontWeight: '800',
                                    color: '#64748b',
                                    textTransform: 'uppercase',
                                    marginBottom: 8,
                                }}
                            >
                                Jump to Page (Current: {currentPage} / {totalPages})
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                {pageMilestones.map((p) => {
                                    const isCurrent = p === currentPage;
                                    return (
                                        <TouchableOpacity
                                            key={`p-${p}`}
                                            onPress={() => {
                                                onJumpToPage?.(p);
                                                setInputVal('');
                                                onClose();
                                            }}
                                            style={{
                                                paddingHorizontal: 12,
                                                paddingVertical: 7,
                                                borderRadius: 10,
                                                backgroundColor: isCurrent ? '#4f46e5' : '#eef2ff',
                                                borderWidth: 1,
                                                borderColor: isCurrent ? '#4f46e5' : '#c7d2fe',
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 12.5,
                                                    fontWeight: '700',
                                                    color: isCurrent ? '#ffffff' : '#3730a3',
                                                }}
                                            >
                                                P{p}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    )}

                    {onChangePageSize && (
                        <View style={{ marginTop: 14 }}>
                            <Text
                                style={{
                                    fontSize: 11,
                                    fontWeight: '800',
                                    color: '#64748b',
                                    textTransform: 'uppercase',
                                    marginBottom: 8,
                                }}
                            >
                                Questions Per Page
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                {PAGE_SIZE_OPTIONS.map((sz) => {
                                    const active = sz === pageSize;
                                    return (
                                        <TouchableOpacity
                                            key={`sz-${sz}`}
                                            onPress={() => onChangePageSize(sz)}
                                            style={{
                                                flex: 1,
                                                paddingVertical: 8,
                                                borderRadius: 10,
                                                alignItems: 'center',
                                                backgroundColor: active ? '#0f172a' : '#f8fafc',
                                                borderWidth: 1,
                                                borderColor: active ? '#0f172a' : '#e2e8f0',
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    fontSize: 12.5,
                                                    fontWeight: '700',
                                                    color: active ? '#ffffff' : '#334155',
                                                }}
                                            >
                                                {sz} / page
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    )}
                </View>
            </View>
        </Modal>
    );
}
