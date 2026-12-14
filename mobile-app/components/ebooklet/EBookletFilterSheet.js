import React, { useMemo, useState } from 'react';
import {
    Modal,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    FlatList,
    Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function EBookletFilterSheet({
    visible,
    onClose,
    title = 'Select Filter',
    items = [],
    selectedId,
    selectedChildId = null,
    onSelect,
    allLabel = 'All',
    totalCount = 0,
}) {
    const [search, setSearch] = useState('');
    const [expandedIds, setExpandedIds] = useState(() => new Set());

    const toggleExpand = (id) => {
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return items;
        return items.reduce((acc, item) => {
            const parentMatch = String(item.label || '').toLowerCase().includes(q);
            const children = Array.isArray(item.children) ? item.children : [];
            const matchingChildren = children.filter((c) =>
                String(c.label || '').toLowerCase().includes(q)
            );
            if (parentMatch || matchingChildren.length > 0) {
                acc.push({
                    ...item,
                    children: parentMatch ? children : matchingChildren,
                });
            }
            return acc;
        }, []);
    }, [items, search]);

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
                <Pressable style={{ flex: 1 }} onPress={onClose} />
                <View
                    style={{
                        backgroundColor: '#ffffff',
                        borderTopLeftRadius: 24,
                        borderTopRightRadius: 24,
                        maxHeight: '78%',
                        paddingTop: 10,
                        paddingBottom: 24,
                    }}
                >
                    <View
                        style={{
                            width: 40,
                            height: 4,
                            borderRadius: 2,
                            backgroundColor: '#e2e8f0',
                            alignSelf: 'center',
                            marginBottom: 12,
                        }}
                    />

                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 18,
                            marginBottom: 12,
                        }}
                    >
                        <Text style={{ fontSize: 17, fontWeight: '800', color: '#0f172a' }}>
                            {title}
                        </Text>
                        <TouchableOpacity
                            onPress={onClose}
                            style={{
                                width: 32,
                                height: 32,
                                borderRadius: 16,
                                backgroundColor: '#f1f5f9',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <Ionicons name="close" size={18} color="#0f172a" />
                        </TouchableOpacity>
                    </View>

                    <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                backgroundColor: '#f1f5f9',
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: '#e2e8f0',
                                paddingHorizontal: 12,
                                height: 42,
                            }}
                        >
                            <Ionicons name="search" size={16} color="#64748b" />
                            <TextInput
                                value={search}
                                onChangeText={setSearch}
                                placeholder="Filter list..."
                                placeholderTextColor="#94a3b8"
                                style={{ flex: 1, marginLeft: 8, color: '#0f172a', fontSize: 14 }}
                            />
                            {search.length > 0 && (
                                <TouchableOpacity onPress={() => setSearch('')}>
                                    <Ionicons name="close-circle" size={16} color="#94a3b8" />
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>

                    <FlatList
                        data={[{ id: null, label: allLabel, count: totalCount }, ...filtered]}
                        keyExtractor={(item, idx) => String(item.id ?? `all-${idx}`)}
                        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
                        renderItem={({ item }) => {
                            const children = Array.isArray(item.children) ? item.children : [];
                            const hasChildren = children.length > 0;
                            const isSearching = search.trim().length > 0;
                            const isExpanded = hasChildren && (isSearching || expandedIds.has(item.id) || selectedId === item.id);
                            const active =
                                item.id === null
                                    ? selectedId === null && selectedChildId === null
                                    : selectedId === item.id && selectedChildId === null;

                            return (
                                <View>
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            borderRadius: 12,
                                            marginBottom: 6,
                                            backgroundColor: active ? '#eef2ff' : '#f8fafc',
                                            borderWidth: 1,
                                            borderColor: active ? '#4f46e5' : '#e2e8f0',
                                        }}
                                    >
                                        {hasChildren && (
                                            <TouchableOpacity
                                                onPress={() => toggleExpand(item.id)}
                                                style={{
                                                    paddingLeft: 10,
                                                    paddingRight: 4,
                                                    paddingVertical: 12,
                                                    justifyContent: 'center',
                                                    alignItems: 'center',
                                                }}
                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                            >
                                                <Ionicons
                                                    name={isExpanded ? 'chevron-down' : 'chevron-forward'}
                                                    size={16}
                                                    color="#64748b"
                                                />
                                            </TouchableOpacity>
                                        )}
                                        <TouchableOpacity
                                            onPress={() => {
                                                onSelect?.(item.id, null);
                                                onClose();
                                            }}
                                            style={{
                                                flex: 1,
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                paddingVertical: 12,
                                                paddingLeft: hasChildren ? 4 : 14,
                                                paddingRight: 14,
                                            }}
                                        >
                                            <Text
                                                style={{
                                                    flex: 1,
                                                    fontSize: 13.5,
                                                    fontWeight: active ? '800' : '600',
                                                    color: active ? '#4338ca' : '#1e293b',
                                                    marginRight: 8,
                                                }}
                                                numberOfLines={2}
                                            >
                                                {item.label}
                                            </Text>
                                            <View
                                                style={{
                                                    backgroundColor: active ? '#4f46e5' : '#e2e8f0',
                                                    paddingHorizontal: 8,
                                                    paddingVertical: 2,
                                                    borderRadius: 999,
                                                }}
                                            >
                                                <Text
                                                    style={{
                                                        fontSize: 11,
                                                        fontWeight: '800',
                                                        color: active ? '#ffffff' : '#475569',
                                                    }}
                                                >
                                                    {item.count}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    </View>

                                    {isExpanded &&
                                        children.map((child) => {
                                            const childActive =
                                                selectedId === item.id && selectedChildId === child.id;
                                            return (
                                                <TouchableOpacity
                                                    key={String(child.id)}
                                                    onPress={() => {
                                                        onSelect?.(item.id, child.id);
                                                        onClose();
                                                    }}
                                                    style={{
                                                        flexDirection: 'row',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        paddingVertical: 10,
                                                        paddingLeft: 14,
                                                        paddingRight: 14,
                                                        marginLeft: 18,
                                                        marginBottom: 5,
                                                        borderRadius: 10,
                                                        backgroundColor: childActive ? '#ecfdf5' : '#ffffff',
                                                        borderWidth: 1,
                                                        borderColor: childActive ? '#10b981' : '#e2e8f0',
                                                    }}
                                                >
                                                    <Text
                                                        style={{
                                                            flex: 1,
                                                            fontSize: 12.5,
                                                            fontWeight: childActive ? '700' : '500',
                                                            color: childActive ? '#065f46' : '#334155',
                                                            marginRight: 8,
                                                        }}
                                                        numberOfLines={2}
                                                    >
                                                        ↳ {child.label}
                                                    </Text>
                                                    <View
                                                        style={{
                                                            backgroundColor: childActive ? '#10b981' : '#e2e8f0',
                                                            paddingHorizontal: 7,
                                                            paddingVertical: 2,
                                                            borderRadius: 999,
                                                        }}
                                                    >
                                                        <Text
                                                            style={{
                                                                fontSize: 10.5,
                                                                fontWeight: '800',
                                                                color: childActive ? '#ffffff' : '#475569',
                                                            }}
                                                        >
                                                            {child.count}
                                                        </Text>
                                                    </View>
                                                </TouchableOpacity>
                                            );
                                        })}
                                </View>
                            );
                        }}
                    />
                </View>
            </View>
        </Modal>
    );
}
