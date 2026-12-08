import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat, type Action } from 'expo-image-manipulator';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../config/firebase';

/** Profile photos are stored as square JPEGs of this size. */
const AVATAR_SIZE = 512;

export type AvatarSource = 'camera' | 'library';

export class AvatarError extends Error {}

/**
 * Lets the user take or choose a photo and crop it to a square (the phone's
 * own crop screen on Android/iOS). Returns null if they cancel.
 */
export async function pickAvatar(source: AvatarSource): Promise<ImagePicker.ImagePickerAsset | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new AvatarError('Allow camera access in your phone settings to take a profile photo.');
    }
  } else if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new AvatarError('Allow photo access in your phone settings to choose a profile photo.');
    }
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true, // shows the crop screen
    aspect: [1, 1],
    quality: 1,
  };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  return result.assets[0];
}

/**
 * Center-crops to a square (needed on web, which has no crop screen), shrinks
 * to AVATAR_SIZE and compresses. Returns a local URI and a base64 copy.
 */
async function prepare(asset: ImagePicker.ImagePickerAsset) {
  const actions: Action[] = [];
  const { width, height } = asset;
  if (width && height && width !== height) {
    const side = Math.min(width, height);
    actions.push({
      crop: { originX: Math.round((width - side) / 2), originY: Math.round((height - side) / 2), width: side, height: side },
    });
  }
  actions.push({ resize: { width: AVATAR_SIZE, height: AVATAR_SIZE } });
  const out = await manipulateAsync(asset.uri, actions, { compress: 0.72, format: SaveFormat.JPEG, base64: true });
  return { uri: out.uri, base64: out.base64 ?? '' };
}

/**
 * Prepares and saves the photo, returning the URL to store as avatarUrl.
 * Uses Firebase Storage when it's available; if Storage isn't enabled for the
 * project (or its rules aren't deployed yet) it falls back to a small inline
 * JPEG, so changing the photo always works.
 */
export async function uploadAvatar(uid: string, asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const { uri, base64 } = await prepare(asset);
  try {
    const upload = async () => {
      const blob = await (await fetch(uri)).blob();
      const fileRef = ref(storage, `avatars/${uid}/${Date.now()}.jpg`);
      await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
      return getDownloadURL(fileRef);
    };
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 20_000));
    return await Promise.race([upload(), timeout]);
  } catch (error) {
    console.warn('[Avatar] Storage upload failed, saving inline instead:', (error as any)?.code ?? error);
    if (!base64) throw new AvatarError('We couldn’t process this photo. Please try another one.');
    return `data:image/jpeg;base64,${base64}`;
  }
}
