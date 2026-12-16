import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Directory, File, Paths } from 'expo-file-system';

function photoDirectory(id) {
  return new Directory(Paths.document, 'profile-' + encodeURIComponent(id));
}

function photos(directory) {
  return directory.exists
    ? directory.list().filter(file => file instanceof File && file.name.startsWith('avatar-'))
    : [];
}

export function useProfilePhoto(id) {
  const [photo, setPhoto] = useState(null);

  useFocusEffect(useCallback(() => {
    if (!id) return;
    try {
      const latest = photos(photoDirectory(id)).sort((a, b) => b.name.localeCompare(a.name))[0];
      setPhoto({ id, uri: latest?.uri });
    } catch {
      setPhoto(null);
    }
  }, [id]));

  const savePhoto = useCallback(async uri => {
    if (!id) throw new Error('Missing profile');
    const directory = photoDirectory(id);
    directory.create({ idempotent: true });
    const previous = photos(directory);
    const source = new File(uri);
    const target = new File(directory, 'avatar-' + Date.now() + source.extension);
    try {
      await source.copy(target);
    } catch (error) {
      if (target.exists) target.delete();
      throw error;
    }
    setPhoto({ id, uri: target.uri });
    for (const file of previous) {
      try { file.delete(); } catch { /* Retry cleanup on the next save. */ }
    }
  }, [id]);

  return { photoUri: photo?.id === id ? photo?.uri : null, savePhoto };
}
