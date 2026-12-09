import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, SafeAreaView, Image, ActivityIndicator, Alert } from 'react-native';
import { Search, SlidersHorizontal, Star, Clock, Phone, MessageCircle, ChevronDown } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { db, auth } from '../../config/firebase';
import { collection, query, where, orderBy, getDocs, onSnapshot } from 'firebase/firestore';
import GradientHeader from '../../components/GradientHeader';
import PageBackground from '../../components/PageBackground';
import ExpertFilterSheet from '../../components/search/ExpertFilterSheet';
import { EXPERT_CATEGORIES } from '../../utils/expertCategories';
import {
  activeFilterCount,
  applyExpertFilters,
  DEFAULT_FILTERS,
  ExpertFilters,
  SORT_OPTIONS,
} from '../../utils/expertFilters';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';
import Avatar from '../../components/Avatar';
import { useViewMode } from '../../utils/useViewMode';
import { switchMode } from '../../utils/userMode';

interface Expert {
  id: string;
  name: string;
  expertise: string;
  experience: number;
  rating: number;
  isOnline: boolean;
  chatRate: number;
  callRate: number;
  image: string;
  reviews: number;
  industry: string;
}

const allExperts: Expert[] = [
  {
    id: '1',
    name: 'Dr. Sarah Chen',
    expertise: 'Tech Leadership, AI Strategy',
    experience: 12,
    rating: 4.9,
    isOnline: true,
    chatRate: 15,
    callRate: 40,
    image: 'https://images.pexels.com/photos/3778603/pexels-photo-3778603.jpeg?auto=compress&cs=tinysrgb&w=400',
    reviews: 128,
    industry: 'Technology'
  },
  {
    id: '2',
    name: 'Michael Rodriguez',
    expertise: 'Investment Banking, Finance',
    experience: 8,
    rating: 4.8,
    isOnline: true,
    chatRate: 20,
    callRate: 50,
    image: 'https://images.pexels.com/photos/2379004/pexels-photo-2379004.jpeg?auto=compress&cs=tinysrgb&w=400',
    reviews: 95,
    industry: 'Finance'
  },
  {
    id: '3',
    name: 'Lisa Thompson',
    expertise: 'Product Management, UX',
    experience: 10,
    rating: 4.9,
    isOnline: false,
    chatRate: 18,
    callRate: 45,
    image: 'https://images.pexels.com/photos/3785077/pexels-photo-3785077.jpeg?auto=compress&cs=tinysrgb&w=400',
    reviews: 76,
    industry: 'Technology'
  },
  {
    id: '4',
    name: 'David Kim',
    expertise: 'Startup Strategy, Venture Capital',
    experience: 15,
    rating: 4.9,
    isOnline: true,
    chatRate: 25,
    callRate: 60,
    image: 'https://images.pexels.com/photos/3831645/pexels-photo-3831645.jpeg?auto=compress&cs=tinysrgb&w=400',
    reviews: 203,
    industry: 'Startup'
  },
  {
    id: '5',
    name: 'Jennifer Brown',
    expertise: 'HR Strategy, People Operations',
    experience: 7,
    rating: 4.7,
    isOnline: true,
    chatRate: 12,
    callRate: 30,
    image: 'https://images.pexels.com/photos/3756679/pexels-photo-3756679.jpeg?auto=compress&cs=tinysrgb&w=400',
    reviews: 64,
    industry: 'Human Resources'
  }
];


export default function SearchScreen() {
  useThemeRefresh();
  const { mode: viewMode, dualRole } = useViewMode();
  // Home's global search bar opens this tab with ?q=...
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [searchQuery, setSearchQuery] = useState(typeof q === 'string' ? q : '');
  const [filters, setFilters] = useState<ExpertFilters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    if (typeof q === 'string') {
      setSearchQuery(q);
      setFilters((prev) => ({ ...prev, category: null }));
    }
  }, [q]);
  const [experts, setExperts] = useState<Expert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    // Get current user ID first
    const getUserId = async () => {
      try {
        const currentUser = auth.currentUser;
        if (currentUser) {
          setCurrentUserId(currentUser.uid);
          console.log('[Search] Current user ID:', currentUser.uid);
          
          // Clean up any self-referential expert entries
          await cleanupSelfExpertEntries(currentUser.uid);
          
          // Load experts after cleanup
          loadExperts();
        }
      } catch (error) {
        console.error('[Search] Error getting user ID:', error);
      }
    };

    getUserId();

    // Reload when any expert profile changes (e.g. goes online/offline), so the
    // list never shows a stale status.
    let first = true;
    const stop = onSnapshot(
      query(collection(db, 'profiles'), where('userType', '==', 'expert')),
      () => {
        if (first) { first = false; return; } // initial load is done above
        loadExperts();
      },
      (error) => console.error('[Search] Live expert updates failed:', error)
    );
    return stop;
  }, []);

  const cleanupSelfExpertEntries = async (userId: string) => {
    try {
      console.log('[Search] Cleaning up self-referential expert entries for user:', userId);
      
      // This prevents a client from appearing in the expert list
      // The database filtering with neq('id', userId) prevents this
      // But we log this to ensure the logic is clear
      console.log('[Search] ✓ Cleanup logic: excluding user ID', userId, 'from expert queries');
    } catch (error) {
      console.error('[Search] Error in cleanup:', error);
    }
  };

  const loadExperts = async () => {
    try {
      
      // Get current user ID if not already set
      let userId = currentUserId;
      if (!userId) {
        const currentUser = auth.currentUser;
        userId = currentUser?.uid;
      }

      console.log('[Search] Loading experts from Firestore, current user:', userId);

      // Query Firestore for all experts (simple query without orderBy to avoid index requirements)
      const profilesRef = collection(db, 'profiles');
      const q = query(
        profilesRef,
        where('userType', '==', 'expert')
      );

      const querySnapshot = await getDocs(q);
      console.log('[Search] Found', querySnapshot.size, 'experts in database');

      const formattedExperts: Expert[] = [];
      
      querySnapshot.forEach((doc) => {
        const profile = doc.data();
        
        // Accounts scheduled for deletion are hidden from listings.
        if (profile.deletionStatus === 'pending') return;

        // Skip current user
        if (profile.id === userId) {
          console.log('[Search] Skipping current user:', profile.name);
          return;
        }

        console.log('[Search] Adding expert:', profile.name, 'with expertise:', profile.expertise);
        
        formattedExperts.push({
          id: profile.id,
          name: profile.name || 'Unknown Expert',
          expertise: profile.expertise || '',
          experience: profile.experience ? parseInt(profile.experience) : 0,
          rating: profile.averageRating || 4.5,
          isOnline: profile.isOnline || false,
          chatRate: profile.chatRate || 0,
          callRate: profile.callRate || 0,
          image: profile.avatarUrl || '',
          reviews: profile.totalSessions || 0,
          industry: profile.industry || 'General'
        });
      });

      console.log('[Search] Formatted', formattedExperts.length, 'experts from real data');
      
      // Only fall back to mock data if no real experts found
      if (formattedExperts.length === 0) {
        console.log('[Search] No real experts found, using mock data');
        setExperts(allExperts);
      } else {
        console.log('[Search] ✓ Showing', formattedExperts.length, 'real experts');
        setExperts(formattedExperts);
      }
      
      setIsLoading(false);
    } catch (error) {
      console.error('[Search] Exception loading experts:', error);
      console.error('[Search] Error details:', error instanceof Error ? error.message : String(error));
      setExperts(allExperts);
      setIsLoading(false);
    }
  };

  const filteredExperts = applyExpertFilters(experts, filters, searchQuery);
  const filterBadge = activeFilterCount(filters);
  const sortLabel = SORT_OPTIONS.find((o) => o.key === filters.sort)?.label ?? 'Recommended';

  const startCall = (expert: Expert, callType: 'audio' | 'video') => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }

    router.push({
      pathname: '/call/[expertId]',
      params: {
        expertId: expert.id,
        expertName: expert.name,
        expertImage: expert.image,
        callType: callType,
        callRate: expert.callRate.toString()
      }
    });
  };

  const ExpertCard = ({ expert }: { expert: Expert }) => (
    <TouchableOpacity 
      style={styles.expertCard}
      onPress={() => router.push(`/expert-detail/${expert.id}`)}
    >
      <View style={styles.expertHeader}>
        <Avatar uri={expert.image} name={expert.name} style={styles.expertAvatar} />
        <View style={styles.expertInfo}>
          <View style={styles.expertNameContainer}>
            <Text style={styles.expertName}>{expert.name}</Text>
            {expert.isOnline && <View style={styles.onlineIndicator} />}
          </View>
          <Text style={styles.expertExpertise}>{expert.expertise}</Text>
          <Text style={styles.expertIndustry}>{expert.industry}</Text>
          <View style={styles.expertStats}>
            <View style={styles.statItem}>
              <Star size={14} color={tc("#F59E0B")} />
              <Text style={styles.statText}>{expert.rating}</Text>
            </View>
            <View style={styles.statItem}>
              <Clock size={14} color={tc("#6B7280")} />
              <Text style={styles.statText}>{expert.experience} yrs</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.reviewText}>{expert.reviews} reviews</Text>
            </View>
          </View>
        </View>
      </View>
      
      <View style={styles.expertActions}>
        <TouchableOpacity 
          style={styles.chatButton}
          onPress={() => router.push({
            pathname: '/chat/[expertId]',
            params: { 
              expertId: expert.id,
              expertName: expert.name,
              expertImage: expert.image,
              chatRate: expert.chatRate.toString()
            }
          })}
        >
          <MessageCircle size={16} color={tc("#2563EB")} />
          <Text style={styles.chatButtonText}>₹{expert.chatRate}/min</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.callButton}
          onPress={() => startCall(expert, 'audio')}
        >
          <Phone size={16} color={tc("#059669")} />
          <Text style={styles.callButtonText}>₹{expert.callRate}/min</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  // Expert search is an Advice-mode feature; experts only land here via an old link or Back.
  if (viewMode === 'expert') {
    return (
      <SafeAreaView style={styles.container}>
        <PageBackground />
        <View style={styles.modeGate}>
          <Search size={44} color={tc('#94A3B8')} />
          <Text style={styles.modeGateTitle}>Finding experts is part of Advice mode</Text>
          <Text style={styles.modeGateText}>
            {dualRole
              ? 'Switch to Advice mode to search and book other experts.'
              : 'You’re signed in as an expert. Your clients, sessions and earnings are on your dashboard.'}
          </Text>
          {dualRole ? (
            <TouchableOpacity
              style={styles.modeGateButton}
              onPress={async () => {
                try {
                  await switchMode('client');
                } catch (e) {
                  Alert.alert('Couldn’t switch', 'Please try again.');
                }
              }}
            >
              <Text style={styles.modeGateButtonText}>Switch to Advice mode</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.modeGateButton} onPress={() => router.replace('/(tabs)')}>
              <Text style={styles.modeGateButtonText}>Go to dashboard</Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <Text style={styles.headerTitle}>Find Experts</Text>
        <TouchableOpacity
          style={styles.filterButton}
          onPress={() => setShowFilters(true)}
          accessibilityRole="button"
          accessibilityLabel={filterBadge ? `Sort and filter, ${filterBadge} active` : 'Sort and filter'}
        >
          <SlidersHorizontal size={20} color={tc("#FFFFFF")} />
          {filterBadge > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{filterBadge}</Text>
            </View>
          )}
        </TouchableOpacity>
      </GradientHeader>

      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
          <Search size={20} color={tc("#6B7280")} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search experts, skills, or industries"
          />
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.industriesContainer}
        contentContainerStyle={styles.industriesContent}
      >
        {[null, ...EXPERT_CATEGORIES.map((c) => c.label)].map((label) => {
          const active = filters.category === label;
          return (
            <TouchableOpacity
              key={label ?? 'all'}
              style={[styles.industryButton, active && styles.industryButtonActive]}
              onPress={() => setFilters((prev) => ({ ...prev, category: label }))}
            >
              <Text style={[styles.industryButtonText, active && styles.industryButtonTextActive]}>{label ?? 'All'}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.filtersRow}>
        <TouchableOpacity
          style={[
            styles.onlineFilter,
            filters.onlineOnly && styles.onlineFilterActive
          ]}
          onPress={() => setFilters((prev) => ({ ...prev, onlineOnly: !prev.onlineOnly }))}
        >
          <View style={[styles.onlineIndicator, !filters.onlineOnly && styles.onlineIndicatorInactive]} />
          <Text style={[
            styles.onlineFilterText,
            filters.onlineOnly && styles.onlineFilterTextActive
          ]}>
            Online Now
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.sortChip} onPress={() => setShowFilters(true)} accessibilityRole="button">
          <Text style={styles.sortChipText} numberOfLines={1}>
            {sortLabel}
          </Text>
          <ChevronDown size={14} color={tc("#1D4ED8")} />
        </TouchableOpacity>
        
        <Text style={styles.resultsCount}>
          {filteredExperts.length} {filteredExperts.length === 1 ? 'expert' : 'experts'}
        </Text>
      </View>

      <ScrollView style={styles.results} showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={tc("#2563EB")} />
            <Text style={styles.loadingText}>Loading experts...</Text>
          </View>
        ) : (
          <View style={styles.expertsContainer}>
            {filteredExperts.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No experts found</Text>
                <Text style={styles.emptySubtext}>Try adjusting your search or filters</Text>
                {(filterBadge > 0 || filters.category || searchQuery) && (
                  <TouchableOpacity
                    style={styles.clearAllButton}
                    onPress={() => {
                      setFilters(DEFAULT_FILTERS);
                      setSearchQuery('');
                    }}
                  >
                    <Text style={styles.clearAllText}>Clear all filters</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              filteredExperts.map((expert) => (
                <ExpertCard key={expert.id} expert={expert} />
              ))
            )}
          </View>
        )}
      </ScrollView>

      <ExpertFilterSheet
        visible={showFilters}
        filters={filters}
        countFor={(draft) => applyExpertFilters(experts, draft, searchQuery).length}
        onApply={(next) => {
          setFilters(next);
          setShowFilters(false);
        }}
        onClose={() => setShowFilters(false)}
      />
    </SafeAreaView>
  );
}

const styles = themedStyles({
  modeGate: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10 },
  modeGateTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', textAlign: 'center', marginTop: 8 },
  modeGateText: { fontSize: 14, lineHeight: 21, color: '#64748B', textAlign: 'center' },
  modeGateButton: { marginTop: 12, backgroundColor: '#2563EB', borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 },
  modeGateButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: 'Inter-Bold',
    color: '#FFFFFF',
  },
  filterBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#F97316',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: { fontSize: 10, fontFamily: 'Inter-Bold', color: '#FFFFFF' },
  sortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 170,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginLeft: 8,
  },
  sortChipText: { fontSize: 13, fontFamily: 'Inter-Medium', color: '#1D4ED8', flexShrink: 1 },
  clearAllButton: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#2563EB',
  },
  clearAllText: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
  filterButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB',
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#1F2937',
  },
  industriesContainer: {
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB',
    maxHeight: 44,
  },
  industriesContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  industryButton: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  industryButtonActive: {
    backgroundColor: '#1E3A8A',
    borderColor: '#1E3A8A',
  },
  industryButtonText: {
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    color: '#1E40AF',
  },
  industryButtonTextActive: {
    color: '#FFFFFF',
  },
  filtersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 4,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB',
  },
  onlineFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    gap: 3,
  },
  onlineFilterActive: {
    backgroundColor: '#ECFDF5',
  },
  onlineIndicator: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10B981',
  },
  onlineIndicatorInactive: {
    backgroundColor: '#D1D5DB',
  },
  onlineFilterText: {
    fontSize: 10,
    fontFamily: 'Inter-Medium',
    color: '#6B7280',
  },
  onlineFilterTextActive: {
    color: '#059669',
  },
  resultsCount: {
    fontSize: 10,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
  },
  results: {
    flex: 1,
  },
  expertsContainer: {
    padding: 8,
    gap: 6,
  },
  expertCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  expertHeader: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  expertAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 8,
  },
  expertInfo: {
    flex: 1,
  },
  expertNameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 1,
  },
  expertName: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
    marginRight: 4,
  },
  expertExpertise: {
    fontSize: 11,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    marginBottom: 2,
  },
  expertIndustry: {
    fontSize: 9,
    fontFamily: 'Inter-Medium',
    color: '#2563EB',
    backgroundColor: '#EBF4FF',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 2,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  expertStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  statText: {
    fontSize: 10,
    fontFamily: 'Inter-Medium',
    color: '#374151',
  },
  reviewText: {
    fontSize: 10,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
  },
  expertActions: {
    flexDirection: 'row',
    gap: 6,
  },
  chatButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EBF4FF',
    borderRadius: 4,
    paddingVertical: 6,
    gap: 3,
  },
  chatButtonText: {
    fontSize: 10,
    fontFamily: 'Inter-SemiBold',
    color: '#2563EB',
  },
  callButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 4,
    paddingVertical: 6,
    gap: 3,
  },
  callButtonText: {
    fontSize: 10,
    fontFamily: 'Inter-SemiBold',
    color: '#059669',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    color: '#6B7280',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
  },
});