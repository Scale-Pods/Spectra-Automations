/**
 * Image and carousel versions. An edit creates a new studio job linked to the one it came from, so
 * earlier images stay. spectra_studio_jobs has no column for the link, so it lives in slides_json:
 * image posts have no slides (the value is { lineage }), carousels keep it on their first slide.
 */
export interface ImageLineage {
    root_job_id: string;
    parent_job_id: string;
    version: number;
    revision_notes: string;
}

export function lineageOf(job: any): ImageLineage | null {
    const s = job?.slides_json;
    return (Array.isArray(s) ? s[0]?.lineage : s?.lineage) || null;
}

export const rootIdOf = (job: any): string => lineageOf(job)?.root_job_id || job?.id;
export const versionOf = (job: any): number => Number(lineageOf(job)?.version) || 1;

/** The slides_json for a new version of `parent`. Carousel slides are queued to be generated again. */
export function slidesForRevision(parent: any, lineage: ImageLineage): any {
    const slides = parent?.slides_json;
    if (parent?.post_type !== 'carousel' || !Array.isArray(slides) || !slides.length) return { lineage };
    return slides.map(({ image_url, status, lineage: _old, ...slide }: any, i: number) => (i === 0 ? { ...slide, lineage } : slide));
}

/** Every version in the same family as `active`, oldest first. */
export function imageVersions(active: any, jobs: any[]): any[] {
    if (!active?.id) return [];
    const root = rootIdOf(active);
    // The open job is the freshest copy of itself.
    const family = [...jobs.filter((j) => j.id !== active.id && rootIdOf(j) === root), active];
    return family.sort((a, b) => versionOf(a) - versionOf(b) || String(a.created_at).localeCompare(String(b.created_at)));
}
