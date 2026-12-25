import { describe, it, expect } from 'vitest'
import { fact, factRange, provOf, citeSSOT, records } from './index'

describe('fact()', () => {
	it('resolves file.recordId.field against the pinned database', () => {
		expect(fact('shafts.P5.depthM')).toBe(36)
		expect(fact('site.site.shaftCountKnown')).toBe(13)
		expect(fact('site.site.servicePeriod')).toEqual({ fromAD: 140, toAD: 350 })
		expect(fact('site.site.servicePeriod.fromAD')).toBe(140)
	})

	it('finds records in arrays by id or code, never by position', () => {
		expect(fact('geology.li2.thicknessRangeM')).toEqual([30, 80])
		expect(fact('site.timeline.first-excav.fromAD')).toBe(1913)
		expect(fact('geology.li2Base.masl.P5')).toBeTypeOf('number')
		expect(fact('geology.raschpetzer-geology.strataDipPct')).toBe(2)
		expect(fact('geology.geology.strataDipPct')).toBe(2)
	})

	it('throws on a path that does not resolve or has no value', () => {
		expect(() => fact('shafts.P99.depthM')).toThrow(/no record "P99"/)
		expect(() => fact('shafts.P5.noSuchField')).toThrow(/no value/)
		expect(() => fact('shafts.P2.depthM')).toThrow(/no value/) // null upstream
		expect(() => fact('nofile.x.y')).toThrow(/unknown file/)
		expect(() => fact('shafts.P5')).toThrow(/file.recordId.field/)
	})

	it('returns a whole list of records', () => {
		expect(records<{ id: string }>('shafts.shafts').map((r) => r.id)).toContain('P5')
		expect(() => records('shafts.shafts.P5')).toThrow(/list of records/)
	})

	it('formats a [min, max] range', () => {
		expect(factRange('site.site.shaftDepthRangeM')).toBe('6–36')
		expect(factRange('site.site.galleryWidthRangeM', { digits: 1 })).toBe('0.5–2.0')
		expect(factRange('site.site.shaftDepthRangeM', { sep: ' to ' })).toBe('6 to 36')
		expect(() => factRange('shafts.P5.depthM')).toThrow(/range/)
	})
})

describe('provOf() / citeSSOT()', () => {
	it('reads the field provenance, inheriting the source from the record or a parent', () => {
		expect(provOf('site.site.servicePeriod')).toMatchObject({
			source: 'brochure2018',
			loc: 'p.4',
		})
		expect(provOf('site.timeline.first-excav.fromAD').source).toBe('brochure2018')
		expect(provOf('shafts.P5.depthM').loc).toBeTruthy()
	})

	it('builds a citation with the source metadata and a PDF page link', () => {
		const c = citeSSOT('site.site.servicePeriod', 'period in service')
		expect(c.id).toBe('c-ssot-site-site-servicePeriod')
		expect(c.title).toMatch(
			/^The Raschpëtzer — A Roman Underground Water Supply System \(p\. 4 — period in service\)$/,
		)
		expect(c.year).toBe(2018)
		expect(c.authors).toContain('Waringo, Guy')
		expect(c.url).toMatch(/\/sources\/raschpetzer-brochure-2018-en\.pdf#page=4$/)
	})
})
