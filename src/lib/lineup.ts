import { supabase } from './supabase';

/**
 * Update a football squad member's active-lineup flag and report the actual
 * database outcome. This prevents the UI from showing a successful XI change
 * when RLS or the matchday selection guard rejected the write.
 */
export async function setFootballActiveLineupInDb(
  squadMemberId: string,
  isActiveLineup: boolean,
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('squad_members')
      .update({ is_active_lineup: isActiveLineup })
      .eq('id', squadMemberId)
      .select('id')
      .maybeSingle();

    if (error) {
      return { success: false, error: error.message };
    }

    if (!data) {
      return { success: false, error: 'Active XI change was not applied.' };
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not update the active XI.',
    };
  }
}
