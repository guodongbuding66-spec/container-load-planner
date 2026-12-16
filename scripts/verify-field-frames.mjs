import assert from 'node:assert/strict';

// Read the rendered perimeter, not the presence of a theme class. A composite
// may share a frame with its own suffix or icon, never with a card or a row.
export async function verifyFieldFrames(page, screen) {
  const result = await page.evaluate(() => {
    const controls = document.querySelectorAll(
      'input:not([type=hidden],[type=checkbox],[type=radio],[type=range],[type=color],[type=button],[type=reset],[type=submit],[type=image]),select,textarea,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"]'
    );
    const issues = [];
    let checked = 0;
    for (const el of controls) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || !el.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue;
      const composite = el.matches('input:only-of-type') &&
        el.parentElement?.matches('.unit-input,.record-search,.scene-cargo-search,.tutorial-search-field,.cargo-size-fields label > div');
      const frame = composite ? el.parentElement : el;
      const css = getComputedStyle(frame);
      const label = el.dataset.testid || el.getAttribute('aria-label') || el.id || el.className || el.tagName;
      checked++;
      for (const side of ['Top','Right','Bottom','Left']) {
        const color = css['border'+side+'Color'];
        const alpha = color.match(/^rgba\([^)]*,\s*([\d.]+)\)$/);
        if (parseFloat(css['border'+side+'Width']) < 1 ||
            ['none','hidden'].includes(css['border'+side+'Style']) ||
            color === 'transparent' || (alpha && Number(alpha[1]) < .5) ||
            color === css.backgroundColor) {
          issues.push([label,side,color,css.backgroundColor]);
          break;
        }
      }
      if (composite && parseFloat(getComputedStyle(el).borderTopWidth) > 0)
        issues.push([label,'double frame']);
    }
    return {checked,issues};
  });
  assert.deepEqual(result.issues, [], screen+' has missing or duplicate field frames '+JSON.stringify(result.issues.slice(0,4)));
  return result.checked;
}

export async function verifySecuringFields(page, capture, width) {
  const panel = page.getByTestId('securing-review-signoff');
  await panel.waitFor({state:'visible'});
  const name = panel.getByTestId('securing-reviewer-name');
  await name.waitFor({state:'visible'});
  const fields = panel.locator('.securing-field input, .securing-field textarea');
  assert.equal(await fields.count(),5);
  const verify = async () => {
    const positions = await fields.evaluateAll(nodes => nodes.map(el => {
      const r=el.getBoundingClientRect(), p=el.closest('form').getBoundingClientRect();
      const css=getComputedStyle(el);
      return {x:r.x,y:r.y,w:r.width,h:r.height,inside:r.left>=p.left-1&&r.right<=p.right+1,
        frame:css.borderTopColor, required:el.getAttribute('aria-required'),
        label:el.labels?.[0]?.textContent?.trim(), font:parseFloat(css.fontSize)};
    }));
    for (const [i,p] of positions.entries()) {
      assert.ok(p.inside && p.w>=116 && p.h>=38 && p.label,JSON.stringify(p));
      if(i<4) assert.equal(p.required,'true');
      if(width<500) assert.ok(p.font>=16);
    }
    const rows = new Set(positions.slice(0,4).map(p=>Math.round(p.y)));
    if(width<500) assert.equal(rows.size,4);
    else assert.ok(rows.size<=2);
    console.log('review controls',width,rows.size,'rows',positions.map(p=>Math.round(p.w)+'x'+Math.round(p.h)).join(' '),positions[0].frame);
    return positions[0].frame;
  };
  const initial = await verify();
  await capture('securing-fields',panel);
  await name.fill('QA');
  await name.focus();
  await name.evaluate(el => Promise.all(el.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))));
  const focused=await name.evaluate(el=>{
    const s=getComputedStyle(el);
    return [s.borderTopColor,parseFloat(s.outlineWidth),s.outlineStyle];
  });
  assert.notEqual(focused[0],initial);
  assert.ok(focused[1]>=2 && focused[2]!=='none');
  await capture('securing-focus',panel);
  await name.fill('');
  await name.blur();
  const previous=await page.evaluate(()=>document.documentElement.getAttribute('data-theme'));
  try {
    await page.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
    await verify();
    await capture('securing-dark',panel);
  } finally {
    await page.evaluate(old=>{
      if(old===null)document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme',old);
    },previous);
  }

  // Placeholders must never become site evidence for a fresh plan.
  for (const id of ['reviewer-role', 'rated-capacity', 'standard-ref']) {
    assert.equal(await panel.getByTestId('securing-'+id).inputValue(), '');
  }
  assert.equal(await panel.locator('[data-testid^="securing-method-"]:checked').count(), 0);
  const acknowledgment = panel.getByTestId('securing-onsite-verified');
  assert.equal(await acknowledgment.isChecked(), false);
  await name.fill('QA Reviewer');
  await acknowledgment.check();
  await panel.getByTestId('securing-signoff-submit').click();
  await panel.getByRole('alert').waitFor({state:'visible'});
  assert.equal(await panel.getByTestId('securing-signoff-revoke').count(), 0);
  await name.fill('');
  await acknowledgment.uncheck();
}
