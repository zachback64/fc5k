const setDiscussion = (() => {
  const dialog = document.querySelector('#discussion');
  const open = document.querySelector('#discuss');
  const form = document.querySelector('#comment-form');
  const posts = document.querySelector('#posts');
  const feedback = document.querySelector('#feedback');
  const drafts = new Map();
  let course, title, revision = 0;
  const keys = new Map();
  function owner(id) {
    try { return localStorage.getItem('fc5k-comment-' + id) || keys.get(id); }
    catch { return keys.get(id); }
  }
  async function request(path, data) {
    const response = await fetch('/api/comments' + path, data ? {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)
    } : {});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Please try again.');
    return result;
  }
  function render(comment, host) {
    const article = document.createElement('article');
    const name = document.createElement('strong');
    name.textContent = comment.nickname || 'Anonymous';
    const time = document.createElement('small');
    time.textContent = new Date(comment.created_at).toLocaleString('en-US', {
      month:'short', day:'numeric', hour:'numeric', minute:'2-digit'
    });
    const message = document.createElement('p');
    message.textContent = comment.message;
    article.append(name, time, message);
    if (host || owner(comment.id)) {
      const remove = document.createElement('button');
      remove.textContent = 'Remove';
      remove.onclick = async () => {
        if (!confirm('Remove this comment?')) return;
        remove.disabled = true;
        try {
          await request('/remove', {id: comment.id, owner: owner(comment.id) || ''});
          keys.delete(comment.id);
          try { localStorage.removeItem('fc5k-comment-' + comment.id); } catch {}
          refresh();
        } catch { feedback.textContent = 'Could not remove this comment. Try again.'; remove.disabled = false; }
      };
      article.append(remove);
    }
    posts.append(article);
  }
  async function refresh() {
    const version = ++revision;
    posts.textContent = 'Loading comments…';
    try {
      const result = await request('/' + course);
      if (version !== revision) return;
      const count = result.comments.length;
      open.textContent = 'Comments' + (count ? ' (' + count + (count === 100 ? '+' : '') + ')' : '');
      posts.textContent = count ? (count === 100 ? 'Latest 100 comments' : '') : 'No comments yet.';
      result.comments.forEach(comment => render(comment, result.host));
    } catch {
      if (version === revision) posts.textContent = 'Comments unavailable. Reopen to retry.';
    }
  }
  open.onclick = () => {
    dialog.querySelector('h2').textContent = title;
    form.elements.message.value = drafts.get(course) || '';
    feedback.textContent = '';
    dialog.showModal();
    dialog.scrollTop = 0;
    refresh();
  };
  dialog.querySelector('.thread-top button').onclick = () => dialog.close();
  form.elements.message.oninput = () => drafts.set(course, form.elements.message.value);
  form.onsubmit = async event => {
    event.preventDefault();
    const key = course;
    const data = Object.fromEntries(new FormData(form));
    if (!data.message.trim()) { feedback.textContent = 'Write a comment first.'; return; }
    const submit = form.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    form.elements.message.readOnly = true;
    feedback.textContent = 'Posting…';
    try {
      const result = await request('', {...data, course:key});
      keys.set(result.id, result.owner);
      try { localStorage.setItem('fc5k-comment-' + result.id, result.owner); } catch {}
      drafts.delete(key);
      if (course === key) {
        form.elements.message.value = '';
        feedback.textContent = 'Posted.';
        refresh();
      }
    } catch (error) {
      if (course === key) feedback.textContent = error.message.includes('wait') ? error.message : 'Could not confirm posting. Check the thread before retrying.';
    } finally {
      submit.disabled = false;
      form.elements.message.readOnly = false;
    }
  };
  window.addEventListener('hashchange', () => dialog.close());
  return (key, name) => {
    course = key;
    title = name;
    open.disabled = false;
    open.textContent = 'Comments';
    refresh();
  };
})();
