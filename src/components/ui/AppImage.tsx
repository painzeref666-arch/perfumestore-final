'use client';

import React, { useState, useCallback, useMemo, memo, useEffect } from 'react';
import Image from 'next/image';

interface AppImageProps {
    src: string;
    alt: string;
    width?: number;
    height?: number;
    className?: string;
    priority?: boolean;
    quality?: number;
    placeholder?: 'blur' | 'empty';
    blurDataURL?: string;
    fill?: boolean;
    /** Retained for backwards compatibility with existing call sites. */
    smartFill?: boolean;
    sizes?: string;
    onClick?: () => void;
    fallbackSrc?: string;
    loading?: 'lazy' | 'eager';
    unoptimized?: boolean;
    [key: string]: any;
}

const AppImage = memo(function AppImage({
    src,
    alt,
    width,
    height,
    className = '',
    priority = false,
    quality = 72,
    placeholder = 'empty',
    blurDataURL,
    fill = false,
    smartFill: _smartFill = false,
    sizes,
    onClick,
    fallbackSrc = '/assets/images/no_image.png',
    loading = 'lazy',
    unoptimized = false,
    style,
    ...props
}: AppImageProps) {
    const [imageSrc, setImageSrc] = useState(src);
    const [hasError, setHasError] = useState(false);

    useEffect(() => {
        setImageSrc(src || fallbackSrc);
        setHasError(false);
    }, [src, fallbackSrc]);

    const isRemoteOrDataUrl = useMemo(
        () => typeof imageSrc === 'string' && (imageSrc.startsWith('data:') || imageSrc.startsWith('blob:')),
        [imageSrc]
    );
    const resolvedUnoptimized = unoptimized || isRemoteOrDataUrl;

    const handleError = useCallback(() => {
        if (!hasError && imageSrc !== fallbackSrc) {
            setImageSrc(fallbackSrc);
            setHasError(true);
        }
    }, [hasError, imageSrc, fallbackSrc]);

    const imageProps = useMemo(() => {
        const baseProps: any = {
            src: imageSrc,
            alt,
            className: [className, onClick ? 'cursor-pointer' : ''].filter(Boolean).join(' '),
            quality,
            placeholder,
            unoptimized: resolvedUnoptimized,
            onError: handleError,
            onClick,
        };

        if (priority) baseProps.priority = true;
        else baseProps.loading = loading;

        if (blurDataURL && placeholder === 'blur') baseProps.blurDataURL = blurDataURL;
        return baseProps;
    }, [imageSrc, alt, className, quality, placeholder, resolvedUnoptimized, priority, loading, handleError, blurDataURL, onClick]);

    if (fill) {
        return (
            <div className="relative h-full w-full overflow-hidden" style={{ width: '100%', height: '100%', background: 'transparent' }}>
                <Image
                    {...imageProps}
                    fill
                    sizes={sizes || '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw'}
                    style={{ objectFit: 'contain', ...(style || {}) }}
                    {...props}
                />
            </div>
        );
    }

    return (
        <Image
            {...imageProps}
            width={width || 400}
            height={height || 300}
            sizes={sizes}
            style={{ objectFit: 'contain', ...(style || {}) }}
            {...props}
        />
    );
});

AppImage.displayName = 'AppImage';

export default AppImage;
