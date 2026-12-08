import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, SafeAreaView, Image, Alert, ActivityIndicator, Modal, Pressable, Platform } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Save, Camera, ImageIcon, Trash2 } from 'lucide-react-native';
import { db, auth } from '../config/firebase';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { AvatarError, AvatarSource, pickAvatar, uploadAvatar } from '../utils/avatar';
import GradientHeader from '../components/GradientHeader';
import PageBackground from '../components/PageBackground';
import Avatar from '../components/Avatar';
import { useThemeRefresh, themedStyles, tc } from '../utils/theme';

interface UserProfile {
  id: string;
  name: string;
  email: string;
  mobileNumber?: string;
  bio: string;
  userType: 'expert' | 'client';
  experience?: string;
  expertise?: string;
  industry?: string;
  chatRate?: number;
  callRate?: number;
  avatarUrl?: string;
}

export default function ProfileEditScreen() {
  useThemeRefresh();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [bio, setBio] = useState('');
  const [experience, setExperience] = useState('');
  const [expertise, setExpertise] = useState('');
  const [industry, setIndustry] = useState('');
  const [chatRate, setChatRate] = useState('');
  const [callRate, setCallRate] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        console.log('[ProfileEdit] No authenticated user');
        setIsLoading(false);
        return;
      }

      // Get email from Firebase Auth
      setEmail(currentUser.email || '');
      console.log('[ProfileEdit] Email from Firebase Auth:', currentUser.email);

      // Fetch complete profile data from Firestore
      const profileRef = doc(db, 'profiles', currentUser.uid);
      const profileSnap = await getDoc(profileRef);
      
      if (profileSnap.exists()) {
        const profileData = profileSnap.data();
        setProfile(profileData);
        setName(profileData.name || '');
        setMobileNumber(profileData.mobileNumber || '');
        setBio(profileData.bio || '');
        setExperience(profileData.experience || '');
        setExpertise(profileData.expertise || '');
        setIndustry(profileData.industry || '');
        setChatRate(profileData.chatRate?.toString() || '');
        setCallRate(profileData.callRate?.toString() || '');
        setAvatarUrl(profileData.avatarUrl || '');
        console.log('[ProfileEdit] ✓ Profile loaded from Firestore:', profileData.name);
      } else {
        console.log('[ProfileEdit] Profile not found in Firestore yet');
        setProfile(null);
      }
    } catch (error) {
      console.log('Error loading profile:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [photoError, setPhotoError] = useState('');

  /** Saves the photo straight away, like other apps, so it isn't lost if the user leaves without tapping Save. */
  const saveAvatar = async (url: string | null) => {
    if (!profile) return;
    await updateDoc(doc(db, 'profiles', profile.id), { avatarUrl: url, updatedAt: new Date().toISOString() });
    setAvatarUrl(url || '');
  };

  const changePhoto = async (source: AvatarSource) => {
    setPhotoSheetOpen(false);
    setPhotoError('');
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const asset = await pickAvatar(source);
      if (!asset) return;
      setUploading(true);
      const url = await uploadAvatar(uid, asset);
      await saveAvatar(url);
    } catch (error: any) {
      console.error('[ProfileEdit] Photo update failed:', error);
      setPhotoError(
        error instanceof AvatarError ? error.message : 'We couldn’t update your photo. Please check your connection and try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    setPhotoSheetOpen(false);
    setPhotoError('');
    try {
      setUploading(true);
      await saveAvatar(null);
    } catch (error) {
      console.error('[ProfileEdit] Photo remove failed:', error);
      setPhotoError('We couldn’t remove your photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // Web has no camera picker in most browsers and no crop screen, so go straight to the file chooser there.
  const pickImage = () => (Platform.OS === 'web' ? changePhoto('library') : setPhotoSheetOpen(true));

  const validateMobileNumber = (number: string): boolean => {
    // Indian mobile number validation (10 digits)
    const mobileRegex = /^[6-9]\d{9}$/;
    return mobileRegex.test(number);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'Please enter your name');
      return;
    }

    if (mobileNumber.trim() && !validateMobileNumber(mobileNumber.trim())) {
      Alert.alert('Error', 'Please enter a valid 10-digit mobile number starting with 6-9');
      return;
    }

    if (profile?.userType === 'expert') {
      if (!expertise.trim()) {
        Alert.alert('Error', 'Please enter your expertise');
        return;
      }
      if (!experience.trim()) {
        Alert.alert('Error', 'Please enter your experience');
        return;
      }
      if (!chatRate || parseFloat(chatRate) <= 0) {
        Alert.alert('Error', 'Please enter a valid chat rate');
        return;
      }
      if (!callRate || parseFloat(callRate) <= 0) {
        Alert.alert('Error', 'Please enter a valid call rate');
        return;
      }
    }

    setIsSaving(true);

    try {
      if (!profile) {
        Alert.alert('Error', 'Profile not found');
        return;
      }

      console.log('[Profile] Saving profile to Firestore...');

      const updateData: any = {
        name: name.trim(),
        bio: bio.trim(),
        mobileNumber: mobileNumber.trim(),
        avatarUrl: avatarUrl || null,
        updatedAt: new Date().toISOString()
      };

      if (profile.userType === 'expert') {
        updateData.expertise = expertise.trim();
        updateData.experience = experience.trim();
        updateData.industry = industry.trim();
        updateData.chatRate = parseFloat(chatRate);
        updateData.callRate = parseFloat(callRate);
      }

      // Update Firestore
      const profileRef = doc(db, 'profiles', profile.id);
      await updateDoc(profileRef, updateData);
      
      console.log('[Profile] ✓ Firestore updated');

      // Firestore automatically syncs via real-time listeners
      // No need for manual local storage update
      console.log('[Profile] ✓ Profile data will be synced via Firestore listeners');

      Alert.alert('Success', 'Profile updated successfully');
      router.back();
    } catch (error: any) {
      console.error('[Profile] ✗ Error updating profile:', error);
      Alert.alert('Error', error.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  if (!profile) {
    return (
      <SafeAreaView style={styles.container}>
        <PageBackground />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tc("#2563EB")} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <PageBackground />
      <GradientHeader style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <ArrowLeft size={24} color={tc("#FFFFFF")} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
        <View style={{ width: 24 }} />
      </GradientHeader>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Avatar Section */}
        <View style={styles.avatarSection}>
          <Pressable
            style={styles.avatarContainer}
            onPress={pickImage}
            disabled={uploading}
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
          >
            <Avatar uri={avatarUrl} name={name || profile.name} style={styles.avatarImage} />
            {uploading && (
              <View style={styles.avatarBusy}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            )}
            <View style={styles.cameraBadge}>
              <Camera size={16} color="#FFFFFF" />
            </View>
          </Pressable>
          <TouchableOpacity onPress={pickImage} disabled={uploading} accessibilityRole="button">
            <Text style={styles.changePhotoLink}>{uploading ? 'Updating photo…' : avatarUrl ? 'Change photo' : 'Add photo'}</Text>
          </TouchableOpacity>
          {photoError ? <Text style={styles.photoError}>{photoError}</Text> : null}
        </View>

        <Modal visible={photoSheetOpen} transparent animationType="slide" onRequestClose={() => setPhotoSheetOpen(false)}>
          <Pressable style={styles.sheetBackdrop} onPress={() => setPhotoSheetOpen(false)}>
            <Pressable style={styles.sheet} onPress={() => {}}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>Profile photo</Text>
              <TouchableOpacity style={styles.sheetOption} onPress={() => changePhoto('camera')} accessibilityRole="button">
                <View style={styles.sheetIcon}><Camera size={20} color={tc('#2563EB')} /></View>
                <Text style={styles.sheetOptionText}>Take photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetOption} onPress={() => changePhoto('library')} accessibilityRole="button">
                <View style={styles.sheetIcon}><ImageIcon size={20} color={tc('#2563EB')} /></View>
                <Text style={styles.sheetOptionText}>Choose from gallery</Text>
              </TouchableOpacity>
              {avatarUrl ? (
                <TouchableOpacity style={styles.sheetOption} onPress={removePhoto} accessibilityRole="button">
                  <View style={[styles.sheetIcon, styles.sheetIconDanger]}><Trash2 size={20} color={tc('#DC2626')} /></View>
                  <Text style={[styles.sheetOptionText, styles.sheetDangerText]}>Remove photo</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.sheetCancel} onPress={() => setPhotoSheetOpen(false)} accessibilityRole="button">
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </TouchableOpacity>
            </Pressable>
          </Pressable>
        </Modal>

        {/* Profile Fields */}
        <View style={styles.formSection}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Login Email (from account)</Text>
            <View style={[styles.input, styles.readOnlyInput]}>
              <Text style={styles.readOnlyText}>{email || 'Loading...'}</Text>
            </View>
            <Text style={styles.helperText}>This is your login email and cannot be changed here</Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Your name"
              value={name}
              onChangeText={setName}
              placeholderTextColor={tc("#D1D5DB")}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Mobile Number</Text>
            <TextInput
              style={styles.input}
              placeholder="10-digit mobile number (e.g., 9876543210)"
              value={mobileNumber}
              onChangeText={setMobileNumber}
              placeholderTextColor={tc("#D1D5DB")}
              keyboardType="phone-pad"
              maxLength={10}
            />
            <Text style={styles.helperText}>Format: 10 digits starting with 6-9</Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Bio</Text>
            <TextInput
              style={[styles.input, styles.bioInput]}
              placeholder="Tell us about yourself"
              value={bio}
              onChangeText={setBio}
              placeholderTextColor={tc("#D1D5DB")}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {profile.userType === 'expert' && (
            <>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Expertise *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Your expertise (e.g., Business, Marketing)"
                  value={expertise}
                  onChangeText={setExpertise}
                  placeholderTextColor={tc("#D1D5DB")}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Experience *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Years of experience or description"
                  value={experience}
                  onChangeText={setExperience}
                  placeholderTextColor={tc("#D1D5DB")}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Industry</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Your industry"
                  value={industry}
                  onChangeText={setIndustry}
                  placeholderTextColor={tc("#D1D5DB")}
                />
              </View>

              <View style={styles.ratesContainer}>
                <View style={[styles.fieldGroup, styles.rateField]}>
                  <Text style={styles.label}>Chat Rate (₹/min) *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    value={chatRate}
                    onChangeText={setChatRate}
                    placeholderTextColor={tc("#D1D5DB")}
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={[styles.fieldGroup, styles.rateField]}>
                  <Text style={styles.label}>Call Rate (₹/min) *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="0"
                    value={callRate}
                    onChangeText={setCallRate}
                    placeholderTextColor={tc("#D1D5DB")}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* Save Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.saveButton, isSaving && styles.buttonDisabled]}
          onPress={handleSave}
          disabled={isSaving}
        >
          <Save size={20} color={tc("#FFFFFF")} />
          <Text style={styles.saveButtonText}>
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = themedStyles({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    borderBottomColor: '#E5E7EB'
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter-SemiBold',
    color: '#FFFFFF'
  },
  content: {
    flex: 1
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#6B7280'
  },
  avatarSection: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: '#FFFFFF',
    marginBottom: 16
  },
  avatarContainer: {
    width: 120,
    height: 120,
    marginBottom: 12,
  },
  avatarImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#E5E7EB'
  },
  avatarPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center'
  },
  avatarBusy: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 60,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2563EB',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePhotoLink: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#2563EB', paddingVertical: 4 },
  photoError: { fontSize: 13, fontFamily: 'Inter-Medium', color: '#DC2626', textAlign: 'center', marginTop: 6, paddingHorizontal: 24 },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', marginBottom: 14 },
  sheetTitle: { fontSize: 17, fontFamily: 'Inter-SemiBold', color: '#0F172A', marginBottom: 8 },
  sheetOption: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 52 },
  sheetIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  sheetIconDanger: { backgroundColor: '#FEF2F2' },
  sheetOptionText: { fontSize: 16, fontFamily: 'Inter-Medium', color: '#0F172A' },
  sheetDangerText: { color: '#DC2626' },
  sheetCancel: { marginTop: 8, height: 50, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  sheetCancelText: { fontSize: 16, fontFamily: 'Inter-SemiBold', color: '#334155' },
  formSection: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 16
  },
  fieldGroup: {
    marginBottom: 20
  },
  label: {
    fontSize: 14,
    fontFamily: 'Inter-SemiBold',
    color: '#1F2937',
    marginBottom: 8
  },
  input: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Inter-Regular',
    color: '#1F2937',
    backgroundColor: '#F9FAFB'
  },
  readOnlyInput: {
    backgroundColor: '#E5E7EB',
    borderColor: '#9CA3AF',
    justifyContent: 'center',
  },
  readOnlyText: {
    fontSize: 14,
    color: '#4B5563',
    fontFamily: 'Inter-Medium'
  },
  helperText: {
    fontSize: 12,
    fontFamily: 'Inter-Regular',
    color: '#6B7280',
    marginTop: 4,
    fontStyle: 'italic'
  },
  bioInput: {
    height: 100
  },
  ratesContainer: {
    flexDirection: 'row',
    gap: 12
  },
  rateField: {
    flex: 1,
    marginBottom: 0
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB'
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 8
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: 'Inter-SemiBold'
  },
  buttonDisabled: {
    opacity: 0.6
  }
});
