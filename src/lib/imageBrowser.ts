import type { PhotoAnalysis, ShelterPet, Species } from '../types';
import { analyzePhoto, extractImageFeatures } from './scoring';

export interface AnalyzedPetPhoto {
  label: string;
  species: Species;
  previewUrl: string;
  /** Set on samples, which are photos of rescues in the demo catalogue. */
  samplePetId?: string;
  analysis: PhotoAnalysis;
}

/** An example pet's portrait, as if someone had added it. */
export const petPhoto = (pet: ShelterPet): AnalyzedPetPhoto => ({
  label: pet.name,
  species: pet.species,
  previewUrl: pet.photoUrl!,
  samplePetId: pet.id,
  analysis: analyzePhoto(pet.features),
});

export async function analyzeUploadedFile(
  file: File,
  species: Species,
): Promise<AnalyzedPetPhoto> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('That file is not a photo. Try a JPG, PNG or WebP.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('This browser cannot open that photo. Try a JPG, PNG or WebP.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const size = 96;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  ctx.drawImage(img, 0, 0, size, size);
  const imageData = ctx.getImageData(0, 0, size, size);
  const features = extractImageFeatures(imageData);
  const analysis = analyzePhoto(features);

  return {
    label: 'Your pet',
    species,
    previewUrl: dataUrl,
    analysis,
  };
}

export const SAMPLE_PHOTOS: AnalyzedPetPhoto[] = [
  {
    label: 'Milo',
    samplePetId: 'my-cat-002',
    species: 'cat',
    previewUrl: '/pets/milo.jpg',
    analysis: analyzePhoto({
      warmth: 0.336,
      brightness: 0.506,
      contrast: 0.55,
      saturation: 0.411,
      redMean: 0.601,
      greenMean: 0.49,
      blueMean: 0.391,
      sharpness: 0.193,
    }),
  },
  {
    label: 'Kopi',
    samplePetId: 'my-dog-001',
    species: 'dog',
    previewUrl: '/pets/kopi.jpg',
    analysis: analyzePhoto({
      warmth: 0.319,
      brightness: 0.403,
      contrast: 0.431,
      saturation: 0.483,
      redMean: 0.452,
      greenMean: 0.404,
      blueMean: 0.253,
      sharpness: 0.315,
    }),
  },
  {
    label: 'Shadow',
    samplePetId: 'my-dog-003',
    species: 'dog',
    previewUrl: '/pets/shadow.jpg',
    analysis: analyzePhoto({
      warmth: 0.011,
      brightness: 0.387,
      contrast: 0.404,
      saturation: 0.173,
      redMean: 0.384,
      greenMean: 0.389,
      blueMean: 0.377,
      sharpness: 0.201,
    }),
  },
];
