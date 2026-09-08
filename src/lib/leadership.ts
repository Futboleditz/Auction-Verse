import { supabase } from './supabase';

export type CaptaincyRole = 'NONE' | 'CAPTAIN' | 'VICE_CAPTAIN';

/**
 * Change Captain / Vice-Captain through the database RPC.
 *
 * The RPC is authoritative because it performs replacements/swaps atomically,
 * enforces the league's weekly change policy, keeps the football kickoff lock
 * active, updates the saved multiplier, and returns real database errors.
 */
export async function changeCaptaincyRoleInDb(
  squadMemberId: string,
  teamId: string,
  role: CaptaincyRole,
): Promise<{ success: boolean; error?: string; policy?: string; remaining?: number | null }> {
  try {
    const { data, error } = await supabase.rpc('change_team_leadership_role', {
      p_squad_member_id: squadMemberId,
      p_team_id: teamId,
      p_role: role,
    });

    if (error) {
      console.warn('[changeCaptaincyRoleInDb] RPC failed:', error.message);
      return { success: false, error: error.message };
    }

    if (data && data.success === false) {
      return {
        success: false,
        error: data.error || 'Could not update Captain/Vice-Captain.',
      };
    }

    return {
      success: true,
      policy: data?.policy,
      remaining: data?.remaining ?? null,
    };
  } catch (err: any) {
    console.error('[changeCaptaincyRoleInDb] Unexpected error:', err);
    return {
      success: false,
      error: err?.message || 'Could not update Captain/Vice-Captain.',
    };
  }
}
