import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, MessageCircle, Phone, Video, Receipt } from 'lucide-react-native';
import { auth } from '../config/firebase';
import GradientHeader from '../components/GradientHeader';
import PageBackground from '../components/PageBackground';
import { themedStyles, tc, useThemeRefresh } from '../utils/theme';
import { formatCurrency } from '../utils/pricing';
import { kindLabel, SessionRecord, subscribeToSessionRecords } from '../utils/sessionBilling';
import { SPACING } from '../constants/Spacing';

type Filter = 'all' | 'spent' | 'earned';

const formatDuration = (s: number) => {
  const sec = Math.max(0, Math.round(s || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const r = sec % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${r.toString().padStart(2, '0')}s`;
  return `${r}s`;
};

const formatWhen = (r: SessionRecord) => {
  const d = (r.startedAt ?? r.createdAt)?.toDate?.();
  if (!d) return '';
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
};

/**
 * Every paid call and chat: who with, when, how long, the rate, and what was
 * spent (as a client) or earned (as an expert).
 */
export default function SessionHistoryScreen() {
  useThemeRefresh();
  const uid = auth.currentUser?.uid;
  const [records, setRecords] = useState<SessionRecord[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    if (!uid) {
      setRecords([]);
      return;
    }
    return subscribeToSessionRecords(uid, setRecords, (e) => {
      console.error('[SessionHistory] Could not load records:', e);
      setError('Couldn’t load your history. Check your connection and try again.');
      setRecords((cur) => cur ?? []);
    });
  }, [uid]);

  const totals = useMemo(() => {
    let spent = 0;
    let earned = 0;
    let seconds = 0;
    (records ?? []).forEach((r) => {
      if (r.clientId === uid) spent += Number(r.amount) || 0;
      if (r.expertId === uid) earned += Number(r.expertShare) || 0;
      seconds += Number(r.durationSeconds) || 0;
    });
    return { spent, earned, seconds, count: records?.length ?? 0 };
  }, [records, uid]);

  const shown = (records ?? []).filter((r) =>
    filter === 'all' ? true : filter === 'spent' ? r.clientId === uid : r.expertId === uid
  );

  const iconFor = (r: SessionRecord) => {
    const color = tc('#2563EB');
    if (r.kind === 'video') return <Video size={20} color={color} />;
    if (r.kind === 'audio') return <Phone size={20} color={color} />;
    return <MessageCircle size={20} color={color} />;
  };

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back" hitSlop={8}>
          <ArrowLeft size={24} color={tc('#FFFFFF')} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Session history</Text>
        <View style={{ width: 24 }} />
      </GradientHeader>

      {records === null ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={tc('#2563EB')} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Spent</Text>
              <Text style={[styles.summaryValue, styles.spent]}>{formatCurrency(totals.spent)}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>Earned</Text>
              <Text style={[styles.summaryValue, styles.earned]}>{formatCurrency(totals.earned)}</Text>
            </View>
          </View>
          <Text style={styles.summaryNote}>
            {totals.count} session{totals.count === 1 ? '' : 's'} · {formatDuration(totals.seconds)} in total
          </Text>

          <View style={styles.chips}>
            {(['all', 'spent', 'earned'] as Filter[]).map((f) => (
              <TouchableOpacity
                key={f}
                style={[styles.chip, filter === f && styles.chipActive]}
                onPress={() => setFilter(f)}
                accessibilityRole="button"
                accessibilityState={{ selected: filter === f }}
              >
                <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>
                  {f === 'all' ? 'All' : f === 'spent' ? 'As client' : 'As expert'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {shown.length === 0 ? (
            <View style={styles.empty}>
              <Receipt size={36} color={tc('#94A3B8')} />
              <Text style={styles.emptyTitle}>No paid sessions yet</Text>
              <Text style={styles.emptyText}>Calls and chats will be listed here with their cost.</Text>
            </View>
          ) : (
            shown.map((r) => {
              const asClient = r.clientId === uid;
              const other = asClient ? r.expertName : r.clientName;
              const amount = asClient ? r.amount : r.expertShare;
              return (
                <View key={r.id} style={styles.row}>
                  <View style={styles.iconWrap}>{iconFor(r)}</View>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {kindLabel(r.kind)} with {other || (asClient ? 'expert' : 'client')}
                    </Text>
                    <Text style={styles.rowMeta}>{formatWhen(r)}</Text>
                    <Text style={styles.rowMeta}>
                      {formatDuration(r.durationSeconds)} · {formatCurrency(r.ratePerMinute)}/min
                      {!asClient && r.expertSettledAmount < r.expertShare ? ' · crediting…' : ''}
                    </Text>
                    {asClient && r.unpaidAmount > 0 ? (
                      <Text style={styles.unpaid}>{formatCurrency(r.unpaidAmount)} not covered by balance</Text>
                    ) : null}
                  </View>
                  <Text style={[styles.amount, asClient ? styles.spent : styles.earned]}>
                    {asClient ? '−' : '+'}
                    {formatCurrency(amount || 0)}
                  </Text>
                </View>
              );
            })
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.page,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: SPACING.page, paddingBottom: 40 },
  summaryRow: { flexDirection: 'row', gap: SPACING.item },
  summaryCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  summaryLabel: { fontSize: 13, color: '#64748B' },
  summaryValue: { fontSize: 22, fontWeight: '700', marginTop: 4 },
  summaryNote: { fontSize: 13, color: '#64748B', marginTop: 10 },
  spent: { color: '#DC2626' },
  earned: { color: '#059669' },
  chips: { flexDirection: 'row', gap: 8, marginTop: SPACING.section, marginBottom: SPACING.item },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipText: { fontSize: 13.5, fontWeight: '600', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  error: { color: '#B91C1C', fontSize: 13, marginBottom: 10 },
  empty: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 32,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: '#334155' },
  emptyText: { fontSize: 13, color: '#94A3B8', textAlign: 'center', paddingHorizontal: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 10,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  rowMeta: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  unpaid: { fontSize: 12.5, color: '#B45309', marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700' },
});
