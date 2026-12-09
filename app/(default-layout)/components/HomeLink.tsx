'use client'

// A link home. From any other page it is followed as the nav's other links
// are, without loading the site again. From the home page itself there is
// nowhere to go but the top of it.
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const scrollBehavior = (): ScrollBehavior =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

const isModifiedClick = (ev: React.MouseEvent<HTMLAnchorElement>) =>
    ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey;

export default function HomeLink({ className, onClick, children }: { className?: string; onClick?: () => void; children: React.ReactNode }) {
    const pathname = usePathname();
    const toTop = (ev: React.MouseEvent<HTMLAnchorElement>) => {
        onClick?.();
        if (pathname !== '/' || isModifiedClick(ev)) return;
        ev.preventDefault();
        if (window.location.hash) window.history.replaceState(null, '', '/');
        window.scrollTo({ top: 0, behavior: scrollBehavior() });
    };
    return <Link href="/" className={className} onClick={toTop}>{children}</Link>;
}

export function SectionLink({ section, className, onClick, children }: { section: string; className?: string; onClick?: () => void; children: React.ReactNode }) {
    const pathname = usePathname();
    const toSection = (ev: React.MouseEvent<HTMLAnchorElement>) => {
        onClick?.();
        if (pathname !== '/' || isModifiedClick(ev)) return;
        const target = document.getElementById(section);
        if (!target) return;
        ev.preventDefault();
        window.history.replaceState(null, '', `/#${section}`);
        target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    };
    return <Link href={`/#${section}`} className={className} onClick={toSection}>{children}</Link>;
}
