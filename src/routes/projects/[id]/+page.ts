import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => redirect(307, resolve('/projects/[id]/step1', { id: params.id }));
