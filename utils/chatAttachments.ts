import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../config/firebase';

/** What's stored on a chat message (messages.attachments[]). */
export interface ChatAttachment {
  type: 'image' | 'file';
  url: string;
  name: string;
  mimeType: string;
  size?: number;
  width?: number;
  height?: number;
}

/** Something picked but not sent yet. */
export interface PendingAttachment {
  id: string;
  type: 'image' | 'file';
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
  width?: number;
  height?: number;
}

export const MAX_ATTACHMENTS = 10;
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // keep in sync with storage.rules
const MAX_IMAGE_SIDE = 1600;
// Without Firebase Storage, images go inline in the message, shrunk step by step until small enough.
const INLINE_STEPS: [number, number][] = [
  [900, 0.6],
  [720, 0.5],
  [540, 0.45],
];
const INLINE_MAX_CHARS = 280_000; // ~210 KB of JPEG

/** Firestore documents max out at 1 MiB; leave room for the rest of the message. */
export const MESSAGE_BUDGET = 800_000;

export class AttachmentError extends Error {}

// Firebase Storage retries failed uploads for up to 10 minutes by default; fail fast instead.
storage.maxUploadRetryTime = 20_000;
storage.maxOperationRetryTime = 20_000;

/** Set after the first failed upload so later photos skip straight to the inline copy. */
let storageUnavailable = false;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function extensionOf(name: string) {
  const m = /\.([a-z0-9]{1,8})$/i.exec(name);
  return m ? m[1].toLowerCase() : '';
}

export function formatBytes(bytes?: number) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Short label for a file card, e.g. "PDF", "DOCX". */
export const fileBadge = (name: string, mimeType?: string) =>
  (extensionOf(name) || mimeType?.split('/')[1] || 'file').slice(0, 4).toUpperCase();

/** Rough size an attachment adds to the Firestore message document. */
const docBytes = (a: ChatAttachment) => a.url.length + a.name.length + 120;

/** Splits attachments into groups that each fit in one Firestore message. */
export function packIntoMessages(items: ChatAttachment[]): ChatAttachment[][] {
  const groups: ChatAttachment[][] = [];
  let current: ChatAttachment[] = [];
  let used = 0;
  for (const item of items) {
    const size = docBytes(item);
    if (current.length && used + size > MESSAGE_BUDGET) {
      groups.push(current);
      current = [];
      used = 0;
    }
    current.push(item);
    used += size;
  }
  if (current.length) groups.push(current);
  return groups;
}

export async function pickFromCamera(): Promise<PendingAttachment[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new AttachmentError('Allow camera access in your phone settings to take a photo.');
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  if (res.canceled) return [];
  return res.assets.map(toPendingImage);
}

/** Pick up to `limit` photos at once. */
export async function pickFromGallery(limit: number): Promise<PendingAttachment[]> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new AttachmentError('Allow photo access in your phone settings to share photos.');
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: Math.max(1, limit),
    orderedSelection: true,
    quality: 1,
  });
  if (res.canceled) return [];
  return res.assets.slice(0, limit).map(toPendingImage);
}

/** Pick documents (PDF, Word, Excel, etc.). */
export async function pickDocuments(limit: number): Promise<PendingAttachment[]> {
  const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' });
  if (res.canceled) return [];
  const tooBig = res.assets.find((a) => (a.size ?? 0) > MAX_FILE_BYTES);
  if (tooBig) throw new AttachmentError(`"${tooBig.name}" is larger than ${formatBytes(MAX_FILE_BYTES)}.`);
  return res.assets.slice(0, limit).map((a) => {
    const isImage = (a.mimeType || '').startsWith('image/');
    return {
      id: newId(),
      type: isImage ? 'image' : 'file',
      uri: a.uri,
      name: a.name,
      mimeType: a.mimeType || 'application/octet-stream',
      size: a.size,
    };
  });
}

function toPendingImage(a: ImagePicker.ImagePickerAsset): PendingAttachment {
  return {
    id: newId(),
    type: 'image',
    uri: a.uri,
    name: a.fileName || `photo-${Date.now()}.jpg`,
    mimeType: a.mimeType || 'image/jpeg',
    size: a.fileSize,
    width: a.width,
    height: a.height,
  };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

async function shrink(item: PendingAttachment, maxSide: number, compress: number, base64 = false) {
  const { width = 0, height = 0 } = item;
  // Unknown size (some document picks): always cap the width.
  const resize =
    !width || !height
      ? [{ resize: { width: maxSide } }]
      : Math.max(width, height) > maxSide
        ? [{ resize: width >= height ? { width: maxSide } : { height: maxSide } }]
        : [];
  return manipulateAsync(item.uri, resize, { compress, format: SaveFormat.JPEG, base64 });
}

async function putInStorage(path: string, uri: string, contentType: string) {
  const blob = await (await fetch(uri)).blob();
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, blob, { contentType });
  return getDownloadURL(fileRef);
}

/** Without Storage, documents up to this size are stored inline (base64 grows them by a third; Firestore caps a doc at 1 MiB). */
export const INLINE_FILE_MAX_BYTES = 550 * 1024;

const NO_STORAGE_MESSAGE = (name: string) =>
  `"${name}" is larger than ${formatBytes(INLINE_FILE_MAX_BYTES)}. Larger documents need Firebase Storage, which isn’t set up for this app yet.`;

async function readAsBase64(uri: string): Promise<string> {
  if (Platform.OS !== 'web') {
    return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  }
  const blob = await (await fetch(uri)).blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

/** Inline copy of a small document, for when Firebase Storage is unavailable. */
async function inlineFile(item: PendingAttachment): Promise<ChatAttachment> {
  if ((item.size ?? 0) > INLINE_FILE_MAX_BYTES) throw new AttachmentError(NO_STORAGE_MESSAGE(item.name));
  let base64: string;
  try {
    base64 = await readAsBase64(item.uri);
  } catch (error) {
    console.warn('[Chat] Could not read file:', error);
    throw new AttachmentError(`We couldn’t read "${item.name}". Please try again.`);
  }
  if (base64.length > (INLINE_FILE_MAX_BYTES * 4) / 3 + 4) throw new AttachmentError(NO_STORAGE_MESSAGE(item.name));
  return {
    type: 'file',
    url: `data:${item.mimeType};base64,${base64}`,
    name: item.name,
    mimeType: item.mimeType,
    size: item.size ?? Math.floor((base64.length * 3) / 4),
  };
}

const safeFileName = (name: string) => name.replace(/[^\w.\- ]+/g, '_').slice(-80) || 'file';

/** Kinds browsers can show in a tab; anything else is downloaded. */
const viewableInBrowser = (mime: string) => mime === 'application/pdf' || mime.startsWith('image/') || mime.startsWith('text/');

/**
 * Opens a received document: in a new tab (or as a download) on web, and on a
 * phone in whatever app handles it, via the share / "Open with" sheet.
 */
export async function openAttachment(file: ChatAttachment): Promise<void> {
  const isInline = file.url.startsWith('data:');

  if (Platform.OS === 'web') {
    // Browsers block opening data: URLs directly, so hand them a blob URL.
    const href = isInline ? URL.createObjectURL(await (await fetch(file.url)).blob()) : file.url;
    const a = document.createElement('a');
    a.href = href;
    a.rel = 'noopener';
    if (viewableInBrowser(file.mimeType)) a.target = '_blank';
    else a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (isInline) setTimeout(() => URL.revokeObjectURL(href), 60_000);
    return;
  }

  let localUri = '';
  const target = `${FileSystem.cacheDirectory}${Date.now()}-${safeFileName(file.name)}`;
  if (isInline) {
    await FileSystem.writeAsStringAsync(target, file.url.slice(file.url.indexOf(',') + 1), {
      encoding: FileSystem.EncodingType.Base64,
    });
    localUri = target;
  } else {
    localUri = (await FileSystem.downloadAsync(file.url, target)).uri;
  }
  if (!(await Sharing.isAvailableAsync())) throw new AttachmentError('This phone can’t open documents from the app.');
  await Sharing.shareAsync(localUri, { mimeType: file.mimeType, dialogTitle: file.name });
}

/**
 * Uploads one attachment and returns what to store on the message. Images are
 * resized first. If Firebase Storage is unavailable, images fall back to a
 * small inline copy; other files need Storage.
 */
export async function uploadAttachment(sessionId: string, item: PendingAttachment): Promise<ChatAttachment> {
  const folder = `chat_attachments/${sessionId}`;

  if (item.type === 'image') {
    if (!storageUnavailable) {
      try {
        const big = await shrink(item, MAX_IMAGE_SIDE, 0.8);
        const url = await withTimeout(putInStorage(`${folder}/${newId()}.jpg`, big.uri, 'image/jpeg'), 25_000);
        return { type: 'image', url, name: item.name, mimeType: 'image/jpeg', width: big.width, height: big.height };
      } catch (error) {
        storageUnavailable = true;
        console.warn('[Chat] Storage upload failed, sending image inline:', (error as any)?.code ?? error);
      }
    }
    // Inline copy, shrunk until it's small enough to sit in a Firestore message.
    for (let i = 0; i < INLINE_STEPS.length; i++) {
      const [side, quality] = INLINE_STEPS[i];
      const small = await shrink(item, side, quality, true);
      if (!small.base64) break;
      if (small.base64.length <= INLINE_MAX_CHARS || i === INLINE_STEPS.length - 1) {
        return {
          type: 'image',
          url: `data:image/jpeg;base64,${small.base64}`,
          name: item.name,
          mimeType: 'image/jpeg',
          width: small.width,
          height: small.height,
        };
      }
    }
    throw new AttachmentError('We couldn’t process this photo. Please try a different one.');
  }

  if (!storageUnavailable) {
    try {
      const path = `${folder}/${newId()}-${safeFileName(item.name)}`;
      const url = await withTimeout(putInStorage(path, item.uri, item.mimeType), 60_000);
      return { type: 'file', url, name: item.name, mimeType: item.mimeType, size: item.size };
    } catch (error) {
      storageUnavailable = true;
      console.warn('[Chat] File upload failed, trying inline:', (error as any)?.code ?? error);
    }
  }
  return inlineFile(item);
}
