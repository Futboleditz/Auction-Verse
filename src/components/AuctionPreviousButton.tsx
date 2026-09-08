import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw } from 'lucide-react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { League } from '../types';
import { supabase } from '../lib/supabase';

interface AuctionPreviousButtonProps {
  activeLeague: League | null;
  user: SupabaseUser | null;
}

export const AuctionPreviousButton: React.FC<AuctionPreviousButtonProps> = ({ activeLeague, user }) => {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [hostChecked, setHostChecked] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    const verifyHost = async () => {
      if (!activeLeague?.id || !user?.id) {
        if (!cancelled) {
          setIsHost(false);
          setHostChecked(true);
        }
        return;
      }

      const localCommissionerId =
        (activeLeague as any).commissionerId || (activeLeague as any).commissioner_id;

      if (localCommissionerId === user.id) {
        if (!cancelled) {
          setIsHost(true);
          setHostChecked(true);
        }
        return;
      }

      const { data, error } = await supabase
        .from('leagues')
        .select('commissioner_id')
        .eq('id', activeLeague.id)
        .single();

      if (!cancelled) {
        setIsHost(!error && data?.commissioner_id === user.id);
        setHostChecked(true);
      }
    };

    setHostChecked(false);
    verifyHost();

    return () => {
      cancelled = true;
    };
  }, [activeLeague, user?.id]);

  useEffect(() => {
    if (!hostChecked || !isHost) {
      setPortalTarget(null);
      return;
    }

    let mount: HTMLDivElement | null = null;

    const attachToHostControls = () => {
      const hostSection = Array.from(document.querySelectorAll('section')).find((section) => {
        const text = section.textContent || '';
        return text.includes('Host controls') && text.includes('Commissioner only');
      });

      if (!hostSection) return false;

      const grids = Array.from(hostSection.querySelectorAll<HTMLElement>('.grid'));
      const controlsGrid = grids.find((grid) => {
        const text = grid.textContent || '';
        return text.includes('Pause') || text.includes('Resume');
      });

      if (!controlsGrid) return false;

      mount = document.createElement('div');
      mount.dataset.auctionPreviousMount = 'true';
      mount.className = 'contents';

      const existingMount = controlsGrid.querySelector<HTMLElement>('[data-auction-previous-mount="true"]');
      if (existingMount) existingMount.remove();

      const endAuctionButton = Array.from(controlsGrid.children).find((child) =>
        (child.textContent || '').includes('End Auction')
      );

      if (endAuctionButton) controlsGrid.insertBefore(mount, endAuctionButton);
      else controlsGrid.appendChild(mount);

      setPortalTarget(mount);
      return true;
    };

    if (!attachToHostControls()) {
      const observer = new MutationObserver(() => {
        if (attachToHostControls()) observer.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true });

      return () => {
        observer.disconnect();
        if (mount?.isConnected) mount.remove();
      };
    }

    return () => {
      if (mount?.isConnected) mount.remove();
    };
  }, [hostChecked, isHost]);

  if (!activeLeague || !hostChecked || !isHost || !portalTarget) return null;

  const handlePrevious = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const { data, error } = await supabase.rpc('restore_previous_unsold_player', {
        p_league_id: activeLeague.id,
      });

      if (error) {
        setMessage(error.message);
      } else if (!data?.success) {
        setMessage(data?.error || 'No previous unsold player is available.');
      } else {
        setMessage('Previous unsold player restored.');
      }
    } catch (err: any) {
      setMessage(err?.message || 'Failed to restore previous unsold player.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <>
      <button
        type="button"
        onClick={handlePrevious}
        disabled={loading}
        className="inline-flex min-h-[40px] items-center justify-center gap-2 border border-[var(--border)] bg-[var(--secondary-surface)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent)]/45 disabled:cursor-not-allowed disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
        aria-label="Restore previous unsold player"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        {loading ? 'Restoring...' : 'Previous'}
      </button>
      {message && (
        <div className="col-span-full text-xs text-[var(--text-secondary)]">
          {message}
        </div>
      )}
    </>,
    portalTarget
  );
};
