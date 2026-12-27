// Nội dung công ty mặc định phải khớp giấy đăng ký doanh nghiệp, không chứa tuyên bố chưa có căn cứ hay dữ liệu cá nhân.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { createSsrHandlers } from '../src/ssr/public-pages.ts';

const img = (id: string, alt: string) => ({ id, alt, variants: [{ profile: 'w960', url: `/media/${id}`, width: 960, height: 640 }] });
const card = {
  id: 'p1', projectCode: 'KGX-1', slug: 'nha-pho', title: 'Nhà phố', summary: 'Tóm tắt',
  category: { code: 'nha-pho', label: 'Nhà phố' }, services: ['thi-cong'], cover: img('a', 'Mặt tiền')
};
const service = {
  async listCategories() { return { items: [] }; },
  async getHomepage() { return { sections: [], featuredProjects: [], estimatorEnabled: false }; },
  async listPublicProjects() { return { items: [card], nextCursor: null }; },
  async getPublicProjectBySlug() {
    return {
      ...card, location: null, areaM2: null, completionYear: null, conditionLabel: 'Đang thi công',
      body: { schemaVersion: 1, blocks: [{ type: 'heading2', text: 'Phần móng' }, { type: 'paragraph', text: 'Nội dung' }] },
      climateConcept: null, materials: null, seoTitle: null, seoDescription: null, related: [],
      media: [
        { usage: 'COVER', sortOrder: 0, asset: img('a', 'Mặt tiền') },
        { usage: 'GALLERY', sortOrder: 0, asset: img('b', 'Mặt tiền') },
        { usage: 'GALLERY', sortOrder: 1, asset: img('c', 'Hố móng') }
      ]
    };
  }
};
const app = createApp({ logSink: { write: () => {} }, ssrHandlers: createSsrHandlers(service as never) });
const get = async (path: string) => {
  const res = await app.request(path);
  assert.equal(res.status, 200, path);
  return res.text();
};

test('public pages show registered company facts and no unsupported claims or owner personal data', async () => {
  for (const path of ['/', '/gioi-thieu', '/dich-vu', '/lien-he']) {
    const html = await get(path);
    assert.ok(html.includes('4201976007'), `${path} shows the business code`);
    assert.ok(html.includes('Công ty TNHH Tư vấn Thiết kế Giám sát &amp; Xây dựng Không Gian Xanh'), path);
    assert.doesNotMatch(html, /2\.500|2011|Cổ phần|Vũng Tàu|Đà Nẵng|Hồ Chí Minh|chuẩn E0|<blockquote/i, path);
    assert.doesNotMatch(html, /căn cước|vốn điều lệ|chủ sở hữu/i, path);
  }
  const about = await get('/gioi-thieu');
  assert.ok(about.includes('31/03/2023') && about.includes('147 Hương Lộ Ngọc Hiệp') && about.includes('KTĐC Đất Lành'));
  assert.ok((await get('/lien-he')).includes('tel:0937177792'));
});

test('project page hides empty facts, shows status and captions, and does not repeat the cover photo', async () => {
  const html = await get('/du-an/nha-pho');
  assert.ok(!html.includes('Đang cập nhật'));
  assert.ok(html.includes('Đang thi công'));
  assert.ok(html.includes('<figcaption>Hố móng</figcaption>'));
  assert.ok(!html.includes('<figcaption>Mặt tiền</figcaption>'));
  assert.ok(html.includes('<h2 class="essay-h2">Phần móng</h2>'));
});
