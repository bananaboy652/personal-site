'use client'

// A link home. From any other page it is followed as the nav's other links
// are, without loading the site again. From the home page itself there is
// nowhere to go but the top of it.
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function HomeLink({ className, onClick, children }: { className?: string; onClick?: () => void; children: React.ReactNode }) {
    const pathname = usePathname();
    const toTop = (ev: React.MouseEvent<HTMLAnchorElement>) => {
        onClick?.();
        // (a click that asks for a new tab or window is left to do that)
        if (pathname !== '/' || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        if (window.location.hash) window.history.replaceState(null, '', '/');
        window.scrollTo({ top: 0 });
    };
    return <Link href="/" className={className} onClick={toTop}>{children}</Link>;
}
