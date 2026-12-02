import type { HTMLAttributes } from 'react';

type PageContainerProps = HTMLAttributes<HTMLDivElement> & {
  variant?: 'fluid' | 'narrow';
};

export function PageContainer({ variant = 'fluid', className = '', ...props }: PageContainerProps) {
  const width = variant === 'narrow' ? 'mx-auto max-w-3xl' : '';
  return (
    <div
      {...props}
      className={`waarwi-page-container w-full min-w-0 px-4 md:px-6 2xl:px-10 ${width} ${className}`}
    />
  );
}
