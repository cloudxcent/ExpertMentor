import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { User, Briefcase, DollarSign, Tag, ArrowRight, ArrowLeft, MessageCircle, Phone } from 'lucide-react-native';
import { auth, db } from '../../config/firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { Mode, roleFields, rolesOf } from '../../utils/userMode';
import { useThemeRefresh, themedStyles, tc } from '../../utils/theme';

interface ProfileData {
  name: string;
  bio: string;
  experience: string;
  expertise: string;
  chatRate: string;
  callRate: string;
  userType: 'expert' | 'client';
}

export default function ProfileSetupScreen() {
  useThemeRefresh();
  const params = useLocalSearchParams();
  const userType = (params.userType as 'expert' | 'client') || 'client';
  // Chosen on the role screen: 'client', 'expert' or both, plus which mode opens first.
  const chosenRoles: Mode[] =
    typeof params.roles === 'string' && params.roles
      ? (params.roles.split(',').filter((r) => r === 'client' || r === 'expert') as Mode[])
      : [userType];
  const chosenMode: Mode = params.activeMode === 'expert' || params.activeMode === 'client' ? params.activeMode : chosenRoles[0];
  /** Set when an existing user adds the expert role from their Profile. */
  const isUpgrade = params.upgrade === '1';

  const [formData, setFormData] = useState<ProfileData>({
    name: '',
    bio: '',
    experience: '',
    expertise: '',
    chatRate: '',
    callRate: '',
    userType: userType
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Prefill the name captured at sign-in (Google/Apple), so users don't retype it.
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    getDoc(doc(db, 'profiles', user.uid))
      .then((snap) => {
        const saved = snap.exists() ? snap.data() : {};
        // "Unknown" is the placeholder for phone/email sign-ins, so don't prefill it.
        const savedName = (saved.name !== 'Unknown' && saved.name) || user.displayName || '';
        setFormData((prev) => ({
          ...prev,
          name: prev.name || savedName,
          bio: prev.bio || saved.bio || '',
          experience: prev.experience || (saved.experience ? String(saved.experience) : ''),
          expertise: prev.expertise || saved.expertise || '',
          chatRate: prev.chatRate || (saved.chatRate ? String(saved.chatRate) : ''),
          callRate: prev.callRate || (saved.callRate ? String(saved.callRate) : ''),
        }));
      })
      .catch(() => {});
  }, []);

  const validateForm = () => {
    if (!formData.name.trim()) {
      setError('Please enter your full name');
      return false;
    }

    if (!formData.bio.trim()) {
      setError('Please enter your bio');
      return false;
    }

    if (formData.userType === 'expert') {
      if (!formData.experience.trim()) {
        setError('Please enter your years of experience');
        return false;
      }

      if (!formData.expertise.trim()) {
        setError('Please enter your areas of expertise');
        return false;
      }

      if (!formData.chatRate || isNaN(Number(formData.chatRate))) {
        setError('Please enter a valid chat rate');
        return false;
      }

      if (!formData.callRate || isNaN(Number(formData.callRate))) {
        setError('Please enter a valid call rate');
        return false;
      }
    }

    return true;
  };

  const handleSaveProfile = async () => {
    if (!validateForm()) return;

    setIsLoading(true);
    setError('');

    try {
      const user = auth.currentUser;
      if (!user) {
        setError('User not authenticated. Please log in again.');
        setIsLoading(false);
        router.replace('/(auth)/login');
        return;
      }

      console.log('[ProfileSetup] Saving profile for user:', user.uid);

      const profilePayload = {
        id: user.uid,
        name: formData.name,
        bio: formData.bio,
        // Test-OTP accounts use a synthetic login email; the real one is already on the profile.
        ...(user.email && !user.email.endsWith('.test') ? { email: user.email } : {}),
        ...(user.phoneNumber ? { phoneNumber: user.phoneNumber } : {}),
        ...roleFields(chosenRoles, chosenMode),
        experience: formData.experience || null,
        expertise: formData.expertise || null,
        chatRate: formData.chatRate ? Number(formData.chatRate) : 0,
        callRate: formData.callRate ? Number(formData.callRate) : 0,
        isOnline: true,
        profileComplete: true,
        onboardingDone: true,
        updatedAt: new Date().toISOString()
      };

      // Check if profile exists
      const docRef = doc(db, 'profiles', user.uid);
      const docSnap = await getDoc(docRef);
      if (isUpgrade && docSnap.exists()) {
        // Keep the roles the user already had (e.g. client) and add the new one.
        const roles = Array.from(new Set<Mode>([...rolesOf(docSnap.data()), ...chosenRoles]));
        Object.assign(profilePayload, roleFields(roles, chosenMode));
      }

      console.log('[ProfileSetup] Profile exists:', docSnap.exists());

      // Save profile to Firestore
      // Merge, so the contact details and avatar saved at sign-in are kept.
      await setDoc(docRef, profilePayload, { merge: true });

      console.log('[ProfileSetup] Profile saved successfully');

      // Data will be retrieved via real-time listeners in appInitialization.ts
      // No need to store in localStorage - Firestore handles everything

      setIsLoading(false);
      router.replace('/(tabs)');
    } catch (err: any) {
      console.error('Profile save error:', err);
      setIsLoading(false);
      setError('Failed to save profile. Please try again.');
    }
  };

  const [isSkipping, setIsSkipping] = useState(false);

  /** Back: new users return to the role choice; people coming from the app return where they were. */
  const handleBack = () => {
    if (isUpgrade) {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)');
      return;
    }
    router.replace('/(auth)/user-type-selection');
  };

  /**
   * Skip: go into the app now and finish later from the Home "Complete your profile" card.
   * Without expertise and prices an expert can't be listed yet, so new users start in Advice
   * mode and can add the expert role later from Profile.
   */
  const handleSkip = async () => {
    if (isSkipping || isLoading) return;
    if (isUpgrade) {
      handleBack();
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      router.replace('/(auth)/login');
      return;
    }
    setIsSkipping(true);
    try {
      await setDoc(doc(db, 'profiles', user.uid), { ...roleFields(['client'], 'client'), onboardingDone: true }, { merge: true });
      router.replace('/(tabs)');
    } catch (err) {
      console.error('[ProfileSetup] skip failed:', err);
      setError('Could not skip right now. Please try again.');
      setIsSkipping(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={[tc('#EBF4FF', 'bg'), tc('#FFFFFF', 'bg')]}
        style={styles.gradient}
      >
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backButton}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={22} color={tc("#1F2937")} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleSkip} disabled={isSkipping} hitSlop={8} accessibilityRole="button">
            {isSkipping ? (
              <ActivityIndicator size="small" color={tc("#2563EB")} />
            ) : (
              <Text style={styles.skipText}>{isUpgrade ? 'Not now' : 'Skip'}</Text>
            )}
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <View style={styles.content}>
            <View style={styles.header}>
              <Text style={styles.title}>{isUpgrade ? 'Become an Expert' : 'Complete Your Profile'}</Text>
              <Text style={styles.subtitle}>
                {userType === 'expert'
                  ? 'Share your expertise and help others'
                  : 'Tell us about yourself'}
              </Text>
            </View>

            <View style={styles.form}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Full Name *</Text>
                <View style={styles.inputContainer}>
                  <User size={20} color={tc("#6B7280")} />
                  <TextInput
                    style={styles.input}
                    value={formData.name}
                    onChangeText={(text) => {
                      setFormData({ ...formData, name: text });
                      setError('');
                    }}
                    placeholder="Enter your full name"
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Bio *</Text>
                <TextInput
                  style={styles.textArea}
                  value={formData.bio}
                  onChangeText={(text) => {
                    setFormData({ ...formData, bio: text });
                    setError('');
                  }}
                  placeholder={
                    userType === 'expert'
                      ? 'Tell clients about your background and experience...'
                      : 'Tell experts what you\'re looking for...'
                  }
                  multiline
                  numberOfLines={4}
                />
              </View>

              {userType === 'expert' && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Years of Experience *</Text>
                    <View style={styles.inputContainer}>
                      <Briefcase size={20} color={tc("#6B7280")} />
                      <TextInput
                        style={styles.input}
                        value={formData.experience}
                        onChangeText={(text) => {
                          setFormData({ ...formData, experience: text });
                          setError('');
                        }}
                        placeholder="e.g., 5"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Areas of Expertise *</Text>
                    <View style={styles.inputContainer}>
                      <Tag size={20} color={tc("#6B7280")} />
                      <TextInput
                        style={styles.input}
                        value={formData.expertise}
                        onChangeText={(text) => {
                          setFormData({ ...formData, expertise: text });
                          setError('');
                        }}
                        placeholder="e.g., Software Development, Product Management"
                      />
                    </View>
                  </View>

                  <View style={styles.ratesSection}>
                    <Text style={styles.ratesSectionTitle}>Set Your Rates</Text>
                    <View style={styles.ratesContainer}>
                      <View style={styles.rateInput}>
                        <Text style={styles.label}>Chat Rate *</Text>
                        <View style={styles.inputContainer}>
                          <MessageCircle size={18} color={tc("#6B7280")} />
                          <Text style={styles.currencySymbol}>₹</Text>
                          <TextInput
                            style={styles.input}
                            value={formData.chatRate}
                            onChangeText={(text) => {
                              setFormData({ ...formData, chatRate: text });
                              setError('');
                            }}
                            placeholder="15"
                            keyboardType="numeric"
                          />
                          <Text style={styles.rateUnit}>/min</Text>
                        </View>
                      </View>

                      <View style={styles.rateInput}>
                        <Text style={styles.label}>Call Rate *</Text>
                        <View style={styles.inputContainer}>
                          <Phone size={18} color={tc("#6B7280")} />
                          <Text style={styles.currencySymbol}>₹</Text>
                          <TextInput
                            style={styles.input}
                            value={formData.callRate}
                            onChangeText={(text) => {
                              setFormData({ ...formData, callRate: text });
                              setError('');
                            }}
                            placeholder="40"
                            keyboardType="numeric"
                          />
                          <Text style={styles.rateUnit}>/min</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </>
              )}

              {error ? (
                <Text style={styles.errorText}>{error}</Text>
              ) : null}

              <TouchableOpacity
                style={[styles.button, isLoading && styles.buttonDisabled]}
                onPress={handleSaveProfile}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color={tc("#FFFFFF")} />
                ) : (
                  <>
                    <Text style={styles.buttonText}>Complete Setup</Text>
                    <ArrowRight size={20} color={tc("#FFFFFF")} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 24,
    paddingTop: 8,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontSize: 15,
    fontFamily: 'Inter-SemiBold',
    color: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontFamily: 'Inter-Bold',
    color: '#1F2937',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    textAlign: 'center',
  },
  form: {
    gap: 20,
  },
  inputGroup: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: '#374151',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#1F2937',
  },
  textArea: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    fontSize: 16,
    fontFamily: 'Inter-Regular',
    color: '#1F2937',
    textAlignVertical: 'top',
    minHeight: 120,
  },
  ratesSection: {
    marginTop: 8,
  },
  ratesSectionTitle: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
    marginBottom: 16,
  },
  ratesContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  rateInput: {
    flex: 1,
    gap: 8,
  },
  currencySymbol: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#374151',
  },
  rateUnit: {
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    color: '#6B7280',
  },
  errorText: {
    fontSize: 14,
    fontFamily: 'Inter-Medium',
    color: '#EF4444',
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    marginTop: 8,
    gap: 8,
  },
  buttonDisabled: {
    backgroundColor: '#9CA3AF',
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: {
    fontSize: 16,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF',
  },
});
