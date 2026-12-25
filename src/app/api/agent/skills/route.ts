import { NextResponse } from 'next/server';
import { AGENT_SKILLS } from '@/lib/agent/registry';
import { getOptionalAuthUser } from '@/lib/auth/session';
import { getSystemSettings, isSkillEnabled } from '@/lib/system/settings';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const user = await getOptionalAuthUser(req);
  const isAdmin = user?.role === 'admin';

  let settings;
  try {
    settings = await getSystemSettings();
  } catch {
    settings = null;
  }

  const skills = AGENT_SKILLS.map((skill) => {
    const enabled = settings ? isSkillEnabled(settings, skill.id) : skill.defaultEnabled;
    return {
      ...skill,
      enabled,
      accessible: enabled || isAdmin,
    };
  });

  return NextResponse.json(
    {
      agentEnabled: settings ? settings.agentEnabled !== false : true,
      skills,
      tier: user?.tier ?? 'guest',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
