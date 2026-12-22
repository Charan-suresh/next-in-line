import type { PhotoAnalysis, Species } from '../types';
import { analyzePhoto, extractImageFeatures } from './scoring';

export interface AnalyzedPetPhoto {
  label: string;
  species: Species;
  previewUrl: string;
  analysis: PhotoAnalysis;
}

export async function analyzeUploadedFile(
  file: File,
  species: Species,
): Promise<AnalyzedPetPhoto> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file. Try a JPG, PNG, or WebP photo.'));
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
    label: file.name.replace(/\.[^.]+$/, ''),
    species,
    previewUrl: dataUrl,
    analysis,
  };
}

export const SAMPLE_PHOTOS: AnalyzedPetPhoto[] = [
  {
    label: 'Sunny Ginger Cat (Sample)',
    species: 'cat',
    previewUrl: '',
    analysis: analyzePhoto({
      warmth: 0.56,
      brightness: 0.63,
      contrast: 0.54,
      saturation: 0.56,
      redMean: 0.72,
      greenMean: 0.54,
      blueMean: 0.35,
      sharpness: 0.76,
    }),
  },
  {
    label: 'Park Dog Portrait (Sample)',
    species: 'dog',
    previewUrl: '',
    analysis: analyzePhoto({
      warmth: 0.38,
      brightness: 0.55,
      contrast: 0.49,
      saturation: 0.46,
      redMean: 0.62,
      greenMean: 0.49,
      blueMean: 0.36,
      sharpness: 0.68,
    }),
  },
  {
    label: 'Dim Indoor Shot (Sample)',
    species: 'dog',
    previewUrl: '',
    analysis: analyzePhoto({
      warmth: -0.14,
      brightness: 0.27,
      contrast: 0.31,
      saturation: 0.19,
      redMean: 0.28,
      greenMean: 0.3,
      blueMean: 0.34,
      sharpness: 0.33,
    }),
  },
];
