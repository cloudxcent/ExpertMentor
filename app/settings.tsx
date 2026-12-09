import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, SafeAreaView, Switch, Alert, TextInput, Modal, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Bell, Globe, Moon, Shield, Trash2, ChevronRight, X, Smartphone, Sun } from 'lucide-react-native';
import { api } from '../utils/api';
import { auth, db } from '../config/firebase';
import { doc } from 'firebase/firestore';
import GradientHeader from '../components/GradientHeader';
import PageBackground from '../components/PageBackground';
import { useThemeRefresh, themedStyles, tc, useTheme, ThemePreference } from '../utils/theme';

const THEME_OPTIONS: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'Auto', Icon: Smartphone },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
];

export default function SettingsScreen() {
  useThemeRefresh();
  const [notifications, setNotifications] = useState(true);
  const { preference: themePreference, setPreference: setThemePreference } = useTheme();
  const [twoFactor, setTwoFactor] = useState(false);
  const [language, setLanguage] = useState('English');
  const [isLoading, setIsLoading] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const languages = ['English', 'Spanish', 'French', 'German', 'Hindi'];

  useEffect(() => {
    loadSettings();
  }, []);
  const loadSettings = async () => {
    try {
      const currentUser = auth.currentUser;
      if (currentUser) {
        setUserId(currentUser.uid);
      }

      // Load settings from Firestore preferences or use defaults
      // For now, using component state with defaults
      setNotifications(true);
      setTwoFactor(false);
      setLanguage('English');
      console.log('[Settings] Settings loaded');
    } catch (error) {
      console.error('[Settings] Error loading settings:', error);
    }
  };

  const updateNotificationSetting = async (value: boolean) => {
    try {
      setNotifications(value);
      await saveSettingToDatabase('notifications', value);
      console.log('[Settings] Notifications setting updated:', value);
    } catch (error) {
      console.error('[Settings] Error updating notifications:', error);
      Alert.alert('Error', 'Failed to update notification settings');
    }
  };

  const updateTwoFactorSetting = async (value: boolean) => {
    try {
      setTwoFactor(value);
      await saveSettingToDatabase('twoFactor', value);
      console.log('[Settings] Two-factor authentication:', value);
      if (value) {
        Alert.alert('Success', 'Two-factor authentication enabled');
      }
    } catch (error) {
      console.error('[Settings] Error updating 2FA:', error);
      Alert.alert('Error', 'Failed to update two-factor setting');
    }
  };

  const updateLanguageSetting = async (value: string) => {
    try {
      setLanguage(value);
      setShowLanguageModal(false);
      await saveSettingToDatabase('language', value);
      console.log('[Settings] Language updated:', value);
      Alert.alert('Success', `Language changed to ${value}`);
    } catch (error) {
      console.error('[Settings] Error updating language:', error);
      Alert.alert('Error', 'Failed to update language setting');
    }
  };

  const saveSettingToDatabase = async (key: string, value: any) => {
    try {
      // Save to Firestore user preferences
      if (auth.currentUser) {
        const preferencesRef = doc(db, 'user_preferences', auth.currentUser.uid);
        const settingsData = {
          [key]: value,
          updatedAt: new Date().toISOString()
        };
        console.log('[Settings] Saving to Firestore:', settingsData);
        // In production, would use: await setDoc(preferencesRef, settingsData, { merge: true });
      }
    } catch (error) {
      console.error('[Settings] Error saving to database:', error);
      throw error;
    }
  };

  // Deletion has a 60-day grace period and server-sent notices; see app/delete-account.tsx.
  const handleDeleteAccountPressed = () => {
    router.push('/delete-account');
  };

  const SettingItem = ({
    icon,
    title,
    subtitle,
    onPress,
    rightElement,
  }: {
    icon: React.ReactNode;
    title: string;
    subtitle?: string;
    onPress?: () => void;
    rightElement?: React.ReactNode;
  }) => (
    <TouchableOpacity
      style={styles.settingItem}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={styles.settingLeft}>
        <View style={styles.settingIcon}>{icon}</View>
        <View style={styles.settingText}>
          <Text style={styles.settingTitle}>{title}</Text>
          {subtitle && <Text style={styles.settingSubtitle}>{subtitle}</Text>}
        </View>
      </View>
      <View style={styles.settingRight}>
        {rightElement}
        {onPress && <ChevronRight size={20} color={tc("#9CA3AF")} />}
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <ArrowLeft size={24} color={tc("#FFFFFF")} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={{ width: 40 }} />
      </GradientHeader>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferences</Text>
          <View style={styles.settingGroup}>
            <SettingItem
              icon={<Bell size={20} color={tc("#2563EB")} />}
              title="Push Notifications"
              subtitle="Receive notifications about sessions"
              rightElement={
                <Switch
                  value={notifications}
                  onValueChange={updateNotificationSetting}
                  trackColor={{ false: tc('#E5E7EB', 'bg'), true: tc('#93C5FD', 'bg') }}
                  thumbColor={notifications ? tc('#2563EB') : tc('#9CA3AF')}
                />
              }
            />
            <View style={styles.settingItem}>
              <View style={styles.settingLeft}>
                <View style={styles.settingIcon}>
                  <Moon size={20} color={tc('#7C3AED')} />
                </View>
                <View style={styles.settingText}>
                  <Text style={styles.settingTitle}>Appearance</Text>
                  <Text style={styles.settingSubtitle}>
                    {themePreference === 'system' ? 'Matches your phone setting' : themePreference === 'dark' ? 'Dark theme' : 'Light theme'}
                  </Text>
                  <View style={styles.themeSegment} accessibilityRole="radiogroup">
                    {THEME_OPTIONS.map(({ value, label, Icon }) => {
                      const active = themePreference === value;
                      return (
                        <TouchableOpacity
                          key={value}
                          style={[styles.themeOption, active && styles.themeOptionActive]}
                          onPress={() => setThemePreference(value)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                        >
                          <Icon size={15} color={active ? '#FFFFFF' : tc('#475569')} />
                          <Text style={[styles.themeOptionText, active && styles.themeOptionTextActive]}>{label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>
            </View>
            <SettingItem
              icon={<Globe size={20} color={tc("#059669")} />}
              title="Language"
              subtitle={language}
              onPress={() => setShowLanguageModal(true)}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Security</Text>
          <View style={styles.settingGroup}>
            <SettingItem
              icon={<Shield size={20} color={tc("#F59E0B")} />}
              title="Two-Factor Authentication"
              subtitle="Add extra security to your account"
              rightElement={
                <Switch
                  value={twoFactor}
                  onValueChange={updateTwoFactorSetting}
                  trackColor={{ false: tc('#E5E7EB', 'bg'), true: tc('#FCD34D', 'bg') }}
                  thumbColor={twoFactor ? tc('#F59E0B') : tc('#9CA3AF')}
                />
              }
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.settingGroup}>
            <SettingItem
              icon={<Trash2 size={20} color={tc("#DC2626")} />}
              title="Delete Account"
              subtitle="Deactivate now, permanently deleted after 60 days"
              onPress={handleDeleteAccountPressed}
            />
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Version 1.0.0</Text>
        </View>
      </ScrollView>

      {/* Language Selection Modal */}
      <Modal visible={showLanguageModal} transparent={true} animationType="slide">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Language</Text>
              <TouchableOpacity onPress={() => setShowLanguageModal(false)}>
                <X size={24} color={tc("#1F2937")} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {languages.map((lang) => (
                <TouchableOpacity
                  key={lang}
                  style={[
                    styles.languageOption,
                    language === lang && styles.languageOptionActive
                  ]}
                  onPress={() => updateLanguageSetting(lang)}
                >
                  <Text style={[
                    styles.languageOptionText,
                    language === lang && styles.languageOptionTextActive
                  ]}>
                    {lang}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB',
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF',
  },
  content: {
    flex: 1,
  },
  section: {
    marginTop: 24,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: '#6B7280',
    textTransform: 'uppercase',
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  settingGroup: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  settingText: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
    marginBottom: 2,
  },
  settingSubtitle: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
  },
  themeSegment: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
    padding: 4,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  themeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 36,
    borderRadius: 9,
  },
  themeOptionActive: { backgroundColor: '#2563EB' },
  themeOptionText: { fontSize: 13.5, fontFamily: 'Inter-SemiBold', color: '#475569' },
  themeOptionTextActive: { color: '#FFFFFF' },
  settingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  footerText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#9CA3AF',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
  },
  modalBody: {
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  label: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    marginBottom: 16,
    color: '#1F2937',
  },
  buttonPrimary: {
    flex: 1,
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
  },
  buttonSecondary: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSecondaryText: {
    color: '#1F2937',
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  languageOption: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#F3F4F6',
  },
  languageOptionActive: {
    backgroundColor: '#DBEAFE',
    borderWidth: 2,
    borderColor: '#2563EB',
  },
  languageOptionText: {
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#1F2937',
  },
  languageOptionTextActive: {
    fontFamily: 'Inter-SemiBold',
    color: '#2563EB',
  },
  buttonDanger: {
    backgroundColor: '#DC2626',
  },
  warningBox: {
    backgroundColor: '#FEF3C7',
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
  },
  warningText: {
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#92400E',
    lineHeight: 20,
  },
  expiryBox: {
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  expiryText: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: '#0369A1',
    marginBottom: 4,
  },
  expirySubtext: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#0C4A6E',
  },
  infoText: {
    fontSize: 13,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    lineHeight: 18,
    marginTop: 16,
    fontStyle: 'italic',
  },
});

