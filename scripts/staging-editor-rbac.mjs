// Run in the browser console on the staging Team page while signed in as the editor.
// Creates one manual workflow definition and checks approval permission with a synthetic run ID.
const stagingOrigin = 'https://astrasai-website-git-staging-varadaraju-n-ys-projects.vercel.app';
const workspaceId = 'hpSVweVt9swy4KWU2Rdn';

if (location.origin !== stagingOrigin) throw new Error('Open Astras AI staging first.');

const membershipResponse = await fetch(`/api/workspaces/${workspaceId}`);
const membership = await membershipResponse.json();
if (!membershipResponse.ok || membership.role !== 'editor') {
  throw new Error('Sign in as an editor of the test workspace.');
}

const workflow = {
  name: 'Staging editor RBAC probe',
  version: 1,
  description: 'Staging permission test. Do not schedule.',
  nodes: [
    { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Start' } },
    { id: 'out', type: 'output', position: { x: 200, y: 0 }, data: { label: 'Output' } },
  ],
  edges: [{ id: 'start-out', source: 'start', target: 'out' }],
};

async function post(path, payload) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await response.json();
  return { status: response.status, error: body.error, definitionId: body.def?.id };
}

const write = await post('/api/workflows/defs', { ...workflow, workspaceId });
const approval = await post(`/api/approvals/${crypto.randomUUID()}/decision`, {
  kind: 'workflow',
  decision: 'approved',
  workspaceId,
  workflow: { id: 'editor-rbac-probe', ...workflow },
  dryRunNoLlm: true,
});

console.table({ write, approval });
if (
  write.status !== 201 ||
  !write.definitionId ||
  approval.status !== 403 ||
  approval.error !== 'Admin or owner role required to approve gated actions.'
) {
  throw new Error('Unexpected editor RBAC results.');
}
