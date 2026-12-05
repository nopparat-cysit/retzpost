import Image from 'next/image';

export function RetzPostWordmark({ className }: { className: string }) {
  return (
    <Image
      src="/icons/retzpost-wordmark-multichannel.png"
      alt="RetzPost"
      width={640}
      height={98}
      unoptimized
      className={`retzpost-wordmark block h-auto max-w-full ${className}`}
    />
  );
}
