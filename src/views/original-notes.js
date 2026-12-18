import { escapeHtml } from '../utils.js';

// Do not interpret HTML, Markdown or URLs. Keep the exact reviewed line breaks.
export function renderOriginalNotes(product, selected = false) {
  const note = product.original;
  if (!note) return '';
  function section(field, title) {
    const value = note[field];
    if (!value?.length) return '';
    const excerpt = note.excerpts?.includes(field) ||
      (field==='seriesDetail' && ['gemini','gpt'].includes(product.category_slug));
    const body = Array.isArray(value)
      ? `<ul>${value.map(item=>`<li>${escapeHtml(item)}</li>`).join('')}</ul>`
      : `<p>${escapeHtml(value)}</p>`;
    return `<section data-original-field="${field}"><h3>${title}${excerpt ? '（节选）' : ''}</h3>${body}</section>`;
  }
  return `
    <details class="original-notes" data-original-sku="${escapeHtml(product.slug)}"${selected ? '' : ' hidden'}>
      <summary>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path stroke-linejoin="round" d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>
        </svg>
        <strong>原站商品说明</strong><span>仅供参考</span>
        <svg class="original-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6"/>
        </svg>
      </summary>
      <div class="original-content">
        <div class="original-scope">以下为西湖原文，交付和售后条款仅适用于原站。本站由售后人工发货，核对订单只需订单号。请勿提交密码、密钥或会话凭据。</div>
        ${section('description', '商品简介')}
        ${section('highlights', '商品亮点')}
        ${section('detailMarkdown', '商品详情')}
        ${section('extraNote', '补充说明')}
        ${section('preOrderNotice', '购买须知')}
        ${section('seriesDetail', '系列说明')}
      </div>
    </details>`;
}
