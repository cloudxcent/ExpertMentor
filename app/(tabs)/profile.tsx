import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, SafeAreaView, Image, Alert, ActivityIndicator, Modal } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { User, Settings, Wallet, Star, MessageCircle, Phone, TrendingUp, Bell, CircleHelp as HelpCircle, LogOut, Pencil, Award, Clock, DollarSign, Zap, CreditCard, Gift, Repeat, ChevronRight, Briefcase, Receipt } from 'lucide-react-native';
import { addClientRole, isDualRole, Mode, modeLabel, rolesOf, switchMode, viewModeOf } from '../../utils/userMode';
import { db, auth } from '../../config/firebase';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { formatCurrency } from '../../utils/pricing';
import { useAuth } from '../../components/AuthWrapper';
import { api } from '../../utils/api';
import GradientHeader from '../../components/GradientHeader';
import PageBackground from '../../components/PageBackground';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';
import Avatar from '../../components/Avatar';

interface UserProfile {
  name: string;
  bio: string;
  experience: string;
  expertise: string;
  chatRate: string;
  callRate: string;
  userType: 'expert' | 'client';
  roles?: string[];
  activeMode?: string;
  avatarUrl?: string;
  totalSessions?: number;
  averageRating?: number;
}

export default function ProfileScreen() {
  useThemeRefresh();
  const { signOut } = useAuth();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [stats, setStats] = useState({
    totalEarnings: 0,
    /** Chat conversations (used by the "My Sessions" menu line). */
    totalSessions: 0,
    /** Paid calls/chats, as an expert (same figure as the Dashboard). */
    paidSessions: 0,
    /** Money paid for sessions, as a client. */
    totalSpent: 0,
    rating: 0,
    reviews: 0,
    walletBalance: 0
  });

  // Earnings, paid sessions and spending live on the profile (kept up to date by
  // billing), so Profile shows the same figures as the Dashboard.
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    return onSnapshot(doc(db, 'profiles', uid), (snap) => {
      const p = snap.data() || {};
      setStats((prev) => ({
        ...prev,
        totalEarnings: Number(p.totalEarnings) || 0,
        paidSessions: Number(p.totalSessions) || 0,
        totalSpent: Number(p.totalSpent) || 0,
        walletBalance: Number(p.walletBalance) || 0,
      }));
    });
  }, []);

  useEffect(() => {
    console.log('[Profile] Component mounted, signOut available:', typeof signOut);
    loadUserProfile();
    loadRealTimeStats();

    return () => {
      // Cleanup if needed
    };
  }, []);

  // Reload when the tab regains focus, e.g. after adding a role or switching mode elsewhere.
  const focusCount = React.useRef(0);
  useFocusEffect(
    React.useCallback(() => {
      if (focusCount.current++ > 0) loadUserProfile();
    }, [])
  );

  const [switching, setSwitching] = useState(false);

  /** Switch side (dual users) or add the missing role (single-role users). */
  const handleRoleAction = async () => {
    if (!userProfile || switching) return;
    const roles = rolesOf(userProfile);
    const mode = viewModeOf(userProfile);
    if (roles.length === 1 && roles[0] === 'client') {
      // Becoming an expert needs expertise and prices first.
      router.push({
        pathname: '/(auth)/profile-setup',
        params: { userType: 'expert', roles: 'expert', activeMode: 'expert', upgrade: '1' },
      });
      return;
    }
    setSwitching(true);
    try {
      if (roles.length === 1) await addClientRole(roles);
      else await switchMode(mode === 'expert' ? 'client' : 'expert');
      router.navigate('/(tabs)');
    } catch (e) {
      console.error('[Profile] role switch failed:', e);
      Alert.alert('Could not switch', 'Please check your connection and try again.');
    } finally {
      setSwitching(false);
    }
  };

  const loadRealTimeStats = async () => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      // Get wallet balance
      const walletBalance = await api.getWalletBalance(currentUser.uid);
      
      // Get session count
      const sessionCount = await api.getUserSessionCount(currentUser.uid);
      
      // Get expert rating if user is expert
      let rating = 0;
      let reviews = 0;

      // Subscribe to real-time rating updates
      api.subscribeToExpertRating(currentUser.uid, (ratingData) => {
        setStats(prev => ({
          ...prev,
          rating: ratingData.averageRating,
          reviews: ratingData.totalReviews,
        }));
      });

      // Subscribe to real-time wallet updates
      api.subscribeToWalletBalance(currentUser.uid, (balance) => {
        setStats(prev => ({
          ...prev,
          walletBalance: balance,
        }));
      });

      // Subscribe to real-time session updates
      api.subscribeToUserSessionCount(currentUser.uid, (count) => {
        setStats(prev => ({
          ...prev,
          totalSessions: count,
        }));
      });

      setStats(prev => ({
        ...prev,
        walletBalance,
        totalSessions: sessionCount,
        rating,
        reviews,
      }));
    } catch (error) {
      console.error('[Profile] Error loading real-time stats:', error);
    }
  };

  const loadUserProfile = async () => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      try {
        // Fetch updated profile from Firestore
        const profileRef = doc(db, 'profiles', currentUser.uid);
        const docSnap = await getDoc(profileRef);

        if (docSnap.exists()) {
          const data = docSnap.data();
          const userProfile = {
            name: data.name || '',
            bio: data.bio || '',
            avatarUrl: data.avatarUrl,
            experience: String(data.experience || ''),
            expertise: data.expertise || '',
            chatRate: String(data.chatRate || '0'),
            callRate: String(data.callRate || '0'),
            userType: data.userType || 'client',
            roles: data.roles,
            activeMode: data.activeMode,
            totalSessions: data.totalSessions || 0,
            averageRating: data.averageRating || 0,
          };
          setUserProfile(userProfile);
        }
      } catch (err) {
        console.log('Error fetching profile from Firestore:', err);
      }
    } catch (error) {
      console.log('Error loading profile:', error);
    }
  };

  const handleLogout = () => {
    console.log('[Profile] Logout button clicked');
    setShowLogoutConfirm(true);
  };

  const confirmLogout = async () => {
    console.log('[Profile] ========== LOGOUT CONFIRMED ==========');
    setShowLogoutConfirm(false);
    setIsLoggingOut(true);
    
    try {
      console.log('[Profile] Calling signOut...');
      await signOut();
      console.log('[Profile] signOut completed, NavigationHandler will redirect');
    } catch (error) {
      console.error('[Profile] ✗ Logout error:', error);
      setIsLoggingOut(false);
      Alert.alert('Logout Failed', error instanceof Error ? error.message : 'Unknown error occurred');
    }
  };

  const cancelLogout = () => {
    console.log('[Profile] Logout cancelled');
    setShowLogoutConfirm(false);
  };


  const MenuSection = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={styles.menuSection}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.menuContainer}>
        {children}
      </View>
    </View>
  );

  const MenuItem = ({ 
    icon, 
    title, 
    subtitle, 
    onPress, 
    showArrow = true,
    color = tc('#374151')
  }: { 
    icon: React.ReactNode; 
    title: string; 
    subtitle?: string; 
    onPress: () => void;
    showArrow?: boolean;
    color?: string;
  }) => (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
      <View style={styles.menuIcon}>
        {icon}
      </View>
      <View style={styles.menuContent}>
        <Text style={[styles.menuTitle, { color }]}>{title}</Text>
        {subtitle && <Text style={styles.menuSubtitle}>{subtitle}</Text>}
      </View>
      {showArrow && <Text style={styles.menuArrow}>›</Text>}
    </TouchableOpacity>
  );

  if (!userProfile) {
    return (
      <SafeAreaView style={styles.container}>
        <PageBackground />
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const viewMode: Mode = viewModeOf(userProfile);

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <GradientHeader style={styles.profileHeader}>
          <View style={styles.profileInfo}>
            <Avatar uri={userProfile.avatarUrl} name={userProfile.name} style={styles.profileImage} />
            <Text style={styles.profileName}>{userProfile.name}</Text>
            <Text style={styles.profileBio}>{userProfile.bio}</Text>
            
            {viewMode === 'expert' && (
              <View style={styles.mentorBadge}>
                <Award size={16} color={tc("#FFFFFF")} />
                <Text style={styles.mentorBadgeText}>Expert</Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={styles.editButton}
            onPress={() => router.push('/profile-edit')}
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            hitSlop={8}
          >
            <Pencil size={18} color={tc("#FFFFFF")} strokeWidth={2.25} />
          </TouchableOpacity>
        </GradientHeader>

        {viewMode === 'expert' ? (
          <View style={styles.statsContainer}>
            <View style={styles.statCard}>
              <DollarSign size={20} color={tc("#059669")} />
              <Text style={styles.statValue}>{formatCurrency(stats.totalEarnings)}</Text>
              <Text style={styles.statLabel}>Total Earnings</Text>
            </View>
            <View style={styles.statCard}>
              <MessageCircle size={20} color={tc("#2563EB")} />
              <Text style={styles.statValue}>{stats.paidSessions}</Text>
              <Text style={styles.statLabel}>Sessions</Text>
            </View>
            <View style={styles.statCard}>
              <Star size={20} color={tc("#F59E0B")} />
              <Text style={styles.statValue}>{stats.rating ? Number(stats.rating).toFixed(1) : 'New'}</Text>
              <Text style={styles.statLabel}>Rating</Text>
            </View>
          </View>
        ) : (
          <View style={styles.statsContainer}>
            <View style={styles.statCard}>
              <Wallet size={20} color={tc("#059669")} />
              <Text style={styles.statValue}>{formatCurrency(stats.walletBalance)}</Text>
              <Text style={styles.statLabel}>Wallet Balance</Text>
            </View>
            <View style={styles.statCard}>
              <Clock size={20} color={tc("#2563EB")} />
              <Text style={styles.statValue}>{stats.totalSessions}</Text>
              <Text style={styles.statLabel}>Chats</Text>
            </View>
            <View style={styles.statCard}>
              <DollarSign size={20} color={tc("#DC2626")} />
              <Text style={styles.statValue}>{formatCurrency(stats.totalSpent)}</Text>
              <Text style={styles.statLabel}>Total Spent</Text>
            </View>
          </View>
        )}

        {(() => {
          const roles = rolesOf(userProfile);
          const dual = isDualRole(userProfile);
          const other: Mode = viewMode === 'expert' ? 'client' : 'expert';
          const title = dual
            ? `Switch to ${modeLabel(other)}`
            : roles[0] === 'client'
              ? 'Become an expert'
              : 'Need advice too?';
          const subtitle = dual
            ? `You're in ${modeLabel(viewMode)}. ${other === 'expert' ? 'Manage your clients and earnings.' : 'Find and book other experts.'}`
            : roles[0] === 'client'
              ? 'Share your skills, set your own chat & call prices, and earn.'
              : 'Book other experts with the same account. Switch anytime.';
          return (
            <TouchableOpacity style={styles.roleCard} onPress={handleRoleAction} activeOpacity={0.85} disabled={switching}>
              <View style={styles.roleIcon}>
                {dual ? <Repeat size={22} color={tc("#FFFFFF")} /> : roles[0] === 'client' ? <Briefcase size={22} color={tc("#FFFFFF")} /> : <User size={22} color={tc("#FFFFFF")} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.roleTitle}>{title}</Text>
                <Text style={styles.roleSubtitle}>{subtitle}</Text>
              </View>
              {switching ? <ActivityIndicator color={tc("#2563EB")} /> : <ChevronRight size={20} color={tc("#2563EB")} />}
            </TouchableOpacity>
          );
        })()}

        <MenuSection title="Account">
          <MenuItem
            icon={<Wallet size={20} color={tc("#059669")} />}
            title="My Wallet"
            subtitle={`${formatCurrency(stats.walletBalance)} available`}
            onPress={() => router.push('/wallet')}
          />
          <MenuItem
            icon={<Gift size={20} color={tc("#F59E0B")} />}
            title="My Offers"
            subtitle="View and redeem special offers"
            onPress={() => router.push('/offers')}
          />
          <MenuItem
            icon={<CreditCard size={20} color={tc("#7C3AED")} />}
            title="Payment Methods"
            subtitle="Manage cards, UPI, bank accounts"
            onPress={() => router.push('/payment-methods')}
          />
          {viewMode === 'expert' && (
            <>
              <MenuItem
                icon={<TrendingUp size={20} color={tc("#2563EB")} />}
                title="Mentor Dashboard"
                subtitle="Manage sessions and availability"
                onPress={() => router.push('/analytics')}
              />
              <MenuItem
                icon={<Zap size={20} color={tc("#F59E0B")} />}
                title="Availability Settings"
                subtitle="Toggle online status and services"
                onPress={() => router.push('/expert-pricing')}
              />
            </>
          )}
          {viewMode === 'client' && (
            <MenuItem
              icon={<User size={20} color={tc("#2563EB")} />}
              title="Client Dashboard"
              subtitle="Quick access to all features"
              onPress={() => router.push('/quick-actions')}
            />
          )}
          <MenuItem
            icon={<MessageCircle size={20} color={tc("#6B7280")} />}
            title="My Sessions"
            subtitle={`${stats.totalSessions} conversation${stats.totalSessions === 1 ? "" : "s"}`}
            onPress={() => router.push('/my-sessions')}
          />
          <MenuItem
            icon={<Receipt size={20} color={tc("#059669")} />}
            title="Session History"
            subtitle="Calls, chats, spent and earned"
            onPress={() => router.push('/session-history')}
          />
          <MenuItem
            icon={<Star size={20} color={tc("#F59E0B")} />}
            title="Reviews & Ratings"
            subtitle={viewMode === 'expert' ? `${stats.reviews} reviews` : 'Your reviews'}
            onPress={() => router.push('/reviews')}
          />
        </MenuSection>

        <MenuSection title="Preferences">
          <MenuItem
            icon={<Bell size={20} color={tc("#6B7280")} />}
            title="Notifications"
            subtitle="Push notifications, alerts"
            onPress={() => router.push('/notifications')}
          />
          <MenuItem
            icon={<Settings size={20} color={tc("#6B7280")} />}
            title="Settings"
            subtitle="Privacy, security, preferences"
            onPress={() => router.push('/settings')}
          />
        </MenuSection>

        <MenuSection title="Support">
          <MenuItem
            icon={<Zap size={20} color={tc("#F59E0B")} />}
            title="Quick Actions"
            subtitle="Fast access to common tasks"
            onPress={() => router.push('/quick-actions')}
          />
          <MenuItem
            icon={<HelpCircle size={20} color={tc("#6B7280")} />}
            title="Help & Support"
            subtitle="FAQs, contact support"
            onPress={() => router.push('/help-support')}
          />
        </MenuSection>

        <View style={styles.logoutSection}>
          {isLoggingOut ? (
            <View style={styles.logoutLoading}>
              <ActivityIndicator size="small" color={tc("#EF4444")} />
              <Text style={styles.logoutLoadingText}>Logging out...</Text>
            </View>
          ) : (
            <MenuItem
              icon={<LogOut size={20} color={tc("#EF4444")} />}
              title="Logout"
              onPress={handleLogout}
              showArrow={false}
              color={tc("#EF4444")}
            />
          )}
        </View>
      </ScrollView>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={showLogoutConfirm}
        transparent={true}
        animationType="fade"
        onRequestClose={cancelLogout}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Logout</Text>
            <Text style={styles.modalMessage}>Are you sure you want to logout?</Text>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={cancelLogout}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.modalButton, styles.logoutButton]}
                onPress={confirmLogout}
              >
                <Text style={styles.logoutButtonText}>Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
  },
  content: {
    flex: 1,
  },
  profileHeader: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    position: 'relative',
  },
  profileInfo: {
    alignItems: 'center',
  },
  profileImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 16,
    borderWidth: 4,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  profileImagePlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 4,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  profileName: {
    fontSize: 24,
    fontFamily: 'Inter-Bold',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  profileBio: {
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#BFDBFE',
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 20,
  },
  mentorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  mentorBadgeText: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF',
  },
  editButton: {
    position: 'absolute',
    top: 16,
    right: 24,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  roleIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTitle: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#1F2937' },
  roleSubtitle: { fontSize: 13, fontFamily: 'Inter-Regular', color: '#6B7280', marginTop: 2, lineHeight: 18 },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: -20,
    marginBottom: 32,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  statValue: {
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    color: '#1F2937',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    marginTop: 4,
  },
  menuSection: {
    paddingHorizontal: 16,
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
    marginBottom: 16,
  },
  menuContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  menuContent: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#374151',
  },
  menuSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    marginTop: 2,
  },
  menuArrow: {
    fontSize: 20,
    color: '#D1D5DB',
    fontFamily: 'Inter-Regular',
  },
  logoutSection: {
    paddingHorizontal: 16,
    marginBottom: 32,
  },
  logoutLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  logoutLoadingText: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#EF4444',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 24,
    width: '80%',
    maxWidth: 300,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: 'Inter-Bold',
    color: '#1F2937',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    marginBottom: 24,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#F3F4F6',
  },
  logoutButton: {
    backgroundColor: '#EF4444',
  },
  cancelButtonText: {
    color: '#374151',
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
  },
  logoutButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
  },
});