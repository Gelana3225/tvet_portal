<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class SafeImageService
{
    private const MAX_DIMENSION = 6000;
    private const MAX_PIXELS = 25000000;

    /**
     * Validate binary image headers and re-encode via GD to strip EXIF and embedded payloads.
     *
     * @return array{path: string, size: int, mime_type: string, extension: string}
     */
    public function sanitizeAndStore(
        UploadedFile $file,
        string $directory,
        string $baseFilename,
        int $minWidth = 200,
        int $minHeight = 200,
        string $fieldName = 'photo'
    ): array {
        $realPath = $file->getRealPath() ?: $file->getPathname();
        if (!$realPath || !is_file($realPath)) {
            throw ValidationException::withMessages([
                $fieldName => ['Uploaded image could not be read.'],
            ]);
        }

        $info = @getimagesize($realPath);
        if ($info === false) {
            throw ValidationException::withMessages([
                $fieldName => ['The uploaded file is not a valid image.'],
            ]);
        }

        [$width, $height, $imageType] = $info;
        if (!in_array($imageType, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) {
            throw ValidationException::withMessages([
                $fieldName => ['Only valid JPG, JPEG, and PNG images are accepted.'],
            ]);
        }

        if ($width < $minWidth || $height < $minHeight) {
            throw ValidationException::withMessages([
                $fieldName => ["The photo resolution is too low. Please upload at least {$minWidth}x{$minHeight} pixels."],
            ]);
        }

        if ($width > self::MAX_DIMENSION || $height > self::MAX_DIMENSION || ($width * $height) > self::MAX_PIXELS) {
            throw ValidationException::withMessages([
                $fieldName => ['Image pixel dimensions are excessively large. Please resize the image below 6000x6000 pixels.'],
            ]);
        }

        $source = $imageType === IMAGETYPE_PNG
            ? @imagecreatefrompng($realPath)
            : @imagecreatefromjpeg($realPath);

        if (!$source) {
            throw ValidationException::withMessages([
                $fieldName => ['Unable to decode the uploaded image data cleanly.'],
            ]);
        }

        // Handle EXIF Orientation on JPEG so portraits remain upright after stripping EXIF
        if ($imageType === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
            $exif = @exif_read_data($realPath);
            $orientation = $exif['Orientation'] ?? 1;
            $source = $this->applyExifOrientation($source, (int) $orientation);
            $width = imagesx($source);
            $height = imagesy($source);
        }

        // Re-draw onto a fresh true-color canvas (flattening transparency to white for clean JPEG IDs)
        $cleanCanvas = imagecreatetruecolor($width, $height);
        if (!$cleanCanvas) {
            imagedestroy($source);
            throw ValidationException::withMessages([
                $fieldName => ['Server could not process the uploaded image.'],
            ]);
        }

        $white = imagecolorallocate($cleanCanvas, 255, 255, 255);
        imagefill($cleanCanvas, 0, 0, $white);
        imagecopyresampled($cleanCanvas, $source, 0, 0, 0, 0, $width, $height, $width, $height);
        unset($source);

        ob_start();
        $encoded = imagejpeg($cleanCanvas, null, 92);
        $binaryData = ob_get_clean();
        unset($cleanCanvas);

        if (!$encoded || $binaryData === false || $binaryData === '') {
            throw ValidationException::withMessages([
                $fieldName => ['Failed to sanitize uploaded image bytes.'],
            ]);
        }

        $extension = 'jpg';
        $relativePath = trim($directory, '/') . '/' . $baseFilename . '.' . $extension;
        Storage::disk('public')->put($relativePath, $binaryData);

        return [
            'path' => $relativePath,
            'size' => strlen($binaryData),
            'mime_type' => 'image/jpeg',
            'extension' => $extension,
        ];
    }

    /**
     * Rotate/flip GD image according to EXIF Orientation before metadata is discarded.
     */
    private function applyExifOrientation($image, int $orientation)
    {
        return match ($orientation) {
            3 => imagerotate($image, 180, 0) ?: $image,
            6 => imagerotate($image, -90, 0) ?: $image,
            8 => imagerotate($image, 90, 0) ?: $image,
            default => $image,
        };
    }
}
