/**
 * Facts from the shared Raschpëtzer fact repo (`raschpetzer-database`), read at build time.
 *
 * The repo is a git submodule at `vendor/raschpetzer-database` (repo root), pinned to a commit
 * of its `main`; moving the pin is a deliberate PR here. Vite inlines the JSON below into the
 * build, so the static site needs no network and the numbers in an article are whatever the
 * pinned commit says.
 *
 * A fact is addressed as `file.recordId.field` (the database's own addressing, see its
 * README), e.g. `shafts.P5.depthM`, `site.site.servicePeriod`, `geology.li2.thicknessRangeM`.
 * A record is found by its key or its `id` (or `code`, for strata), never by its position in an array;
 * deeper segments walk into the value the same way (`site.timeline.first-excav.fromAD`).
 *
 * - `fact(path)` returns the value; it throws (failing the build and the tests) when the path
 *   does not resolve or the value is null, so a fact renamed or removed upstream cannot turn
 *   into an empty string on the site.
 * - `citeSSOT(path)` returns a `Citation` for the fact, built from its provenance in the
 *   database (`_prov.<field>.{source, loc}`, else the record's or a parent's `source`).
 */
import { base } from '$app/paths'
import type { Citation } from '$lib/wikipedia/data/types'
import geology from '$ssot/data/geology.json'
import shafts from '$ssot/data/shafts.json'
import site from '$ssot/data/site.json'
import sources from '$ssot/data/sources.json'

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }
type Obj = { [k: string]: Json }

/** The database files the demo reads. Add a file here (and its import) to address it. */
const FILES: Record<string, Obj> = {
	geology: geology as unknown as Obj,
	shafts: shafts as unknown as Obj,
	site: site as unknown as Obj,
	sources: sources as unknown as Obj,
}

const isObj = (v: Json | undefined): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const keyOf = (v: Json): string | undefined =>
	isObj(v) ? ((v.id ?? v.code) as string | undefined) : undefined

/** One step down: an own key, else an array element (here or one array below) with that id/code. */
function step(node: Json, seg: string): Json | undefined {
	if (Array.isArray(node)) return node.find((v) => keyOf(v) === seg)
	if (!isObj(node)) return undefined
	if (seg in node) return node[seg]
	for (const v of Object.values(node)) {
		if (Array.isArray(v)) {
			const hit = v.find((x) => keyOf(x) === seg)
			if (hit !== undefined) return hit
		}
	}
	return undefined
}

/** Every object below `root` (breadth first) whose id/code is `id`, or that a key `id` names. */
function findRecords(root: Obj, id: string): { rec: Json; chain: Obj[] }[] {
	const hits: { rec: Json; chain: Obj[] }[] = []
	const queue: { node: Json; chain: Obj[] }[] = [{ node: root, chain: [] }]
	while (queue.length) {
		const { node, chain } = queue.shift()!
		if (Array.isArray(node)) {
			for (const v of node) {
				if (keyOf(v) === id) hits.push({ rec: v, chain })
				else queue.push({ node: v, chain })
			}
		} else if (isObj(node)) {
			for (const [k, v] of Object.entries(node)) {
				if (k.startsWith('_')) continue // _doc, _prov, _meta: not records
				if (k === id || keyOf(v) === id) hits.push({ rec: v, chain: [...chain, node] })
				else if (v && typeof v === 'object')
					queue.push({ node: v, chain: [...chain, node] })
			}
		}
	}
	return hits
}

interface Resolved {
	value: Json
	/** The record the path's first field belongs to, and the objects above it (nearest last). */
	record: Obj
	parents: Obj[]
	/** The record's field the path names (the key of its `_prov` entry). */
	field: string
}

function resolve(path: string): Resolved {
	const [file, recordId, field, ...rest] = path.split('.')
	const root = FILES[file]
	if (!root)
		throw new Error(
			`ssot: unknown file "${file}" in "${path}" (known: ${Object.keys(FILES).join(', ')})`,
		)
	if (!recordId || !field) throw new Error(`ssot: "${path}" is not file.recordId.field`)
	const hits = findRecords(root, recordId)
	if (hits.length === 0)
		throw new Error(`ssot: no record "${recordId}" in ${file}.json ("${path}")`)
	if (hits.length > 1)
		throw new Error(`ssot: record "${recordId}" is ambiguous in ${file}.json ("${path}")`)
	const { rec, chain } = hits[0]
	if (!isObj(rec)) throw new Error(`ssot: "${file}.${recordId}" is not a record ("${path}")`)
	let value = step(rec, field)
	for (const seg of rest) value = value === undefined ? undefined : step(value, seg)
	if (value === undefined || value === null)
		throw new Error(`ssot: "${path}" has no value at the pinned database commit`)
	return { value, record: rec, parents: chain, field }
}

/** The value of a fact, e.g. `fact('shafts.P5.depthM')` → 36. Throws if it does not resolve. */
export function fact<T = Json>(path: string): T {
	return resolve(path).value as T
}

/** A number as text, with a fixed number of decimals if `digits` is given. */
export const num = (v: number, digits?: number): string =>
	digits === undefined ? String(v) : v.toFixed(digits)

/**
 * A `[min, max]` fact as text: `factRange('site.site.shaftDepthRangeM')` → "6–36",
 * `factRange('site.site.galleryWidthRangeM', { digits: 1 })` → "0.5–2.0".
 */
export function factRange(path: string, opts: { sep?: string; digits?: number } = {}): string {
	const v = fact<unknown>(path)
	if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number'))
		throw new Error(`ssot: "${path}" is not a [min, max] range`)
	return `${num(v[0], opts.digits)}${opts.sep ?? '–'}${num(v[1], opts.digits)}`
}

/** A whole list of records, e.g. `records('shafts.shafts')`: for tables generated from the data. */
export function records<T = Obj>(path: string): T[] {
	const [file, key, ...rest] = path.split('.')
	const v = rest.length === 0 ? FILES[file]?.[key] : undefined
	if (!Array.isArray(v)) throw new Error(`ssot: "${path}" is not a list of records (file.key)`)
	return v as T[]
}

interface ProvEntry {
	source?: string
	loc?: string
	note?: string
}

/** Where the demo hosts a source's PDF (served from `static/`), for page deep links. */
const SOURCE_PDF: Record<string, string> = {
	brochure2018: '/sources/raschpetzer-brochure-2018-en.pdf',
}

/** The provenance of a fact: its source id and locator. */
export function provOf(path: string): { source: string; loc?: string; note?: string } {
	const { record, parents, field } = resolve(path)
	const prov = ((record._prov as Obj | undefined)?.[field] ?? {}) as ProvEntry
	const source =
		prov.source ??
		(record.source as string | undefined) ??
		[...parents]
			.reverse()
			.map((p) => p.source as string | undefined)
			.find(Boolean)
	if (!source) throw new Error(`ssot: "${path}" has no source in the database`)
	return { source, loc: prov.loc, note: prov.note }
}

/** "p.4; fig.3-1" → "p. 4; fig. 3-1" (the demo's citation-title style). */
const humanLoc = (loc: string) => loc.replace(/\b(p|fig)\.(?=\S)/g, '$1. ')

/**
 * A `Citation` for a fact, from its provenance in the database: the source's title, authors,
 * year and publisher, the locator, and a link to the hosted PDF at the first cited page.
 * `label` adds a short "what" to the title, as the demo's hand-written citations do.
 */
export function citeSSOT(path: string, label?: string): Citation {
	const { source, loc } = provOf(path)
	const src = (sources as unknown as Obj)[source]
	if (!isObj(src)) throw new Error(`ssot: "${path}" cites unknown source "${source}"`)
	const where = [loc && humanLoc(loc), label].filter(Boolean).join(' — ')
	const page = loc?.match(/\bp\.(\d+)/)?.[1]
	const pdf = SOURCE_PDF[source]
	const url = pdf
		? `${base}${pdf}${page ? `#page=${page}` : ''}`
		: (src.url as string | undefined)
	return {
		id: `c-ssot-${path.replace(/[^A-Za-z0-9-]+/g, '-')}`,
		title: where ? `${src.title} (${where})` : String(src.title),
		authors: Array.isArray(src.authors) ? src.authors.join('; ') : undefined,
		year: typeof src.year === 'number' ? src.year : undefined,
		publisher: typeof src.publisher === 'string' ? src.publisher : undefined,
		url,
	}
}
