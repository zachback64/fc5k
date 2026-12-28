(() => {
  const poll = document.querySelector('#poll');
  const form = poll.querySelector('form');
  const choices = poll.querySelector('#choices');
  const status = poll.querySelector('#vote-status');
  const cast = poll.querySelector('#cast');
  const withdraw = poll.querySelector('#withdraw');
  const names = {harbour:'Harbour Terrace · Current', claremont:'Claremont loop', arthur:'A · Arthur', wilder:'B · Wilder twice', chandler:'C · Chandler', eight:'D · Figure eight'};
  let saved, busy = false;

  function controls() {
    const choice = form.elements.course?.value;
    cast.disabled = busy || !choice || choice === saved;
    cast.textContent = !saved ? 'Cast vote' : choice === saved ? 'Vote saved' : 'Change vote';
    withdraw.hidden = !saved;
    withdraw.disabled = busy;
    choices.querySelectorAll('input').forEach(input => input.disabled = busy);
  }

  function render({totals, choice}) {
    saved = choice;
    const total = Object.values(totals).reduce((sum, value) => sum + value, 0);
    choices.replaceChildren();
    for (const [key, name] of Object.entries(names)) {
      const row = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'course';
      radio.value = key;
      radio.checked = saved === key;
      const count = document.createElement('strong');
      count.textContent = totals[key];
      row.style.setProperty('--share', (total ? totals[key] / total * 100 : 0) + '%');
      row.append(radio, name, count);
      choices.append(row);
    }
    poll.querySelector('#vote-total').textContent = total + (total === 1 ? ' vote' : ' votes');
  }

  async function update(course) {
    if (busy) return;
    busy = true;
    const read = course === undefined;
    controls();
    status.textContent = read ? 'Loading votes…' : 'Saving…';
    try {
      const response = await fetch('/api/votes', read ? {} : {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({course})
      });
      const data = await response.json();
      if (!response.ok) {
        status.textContent = data.error;
        return;
      }
      render(data);
      status.textContent = read ? '' : course ? 'You voted for ' + names[course] + '.' : 'Vote removed.';
    } catch {
      status.textContent = 'Could not confirm the tally. Reopen the poll to check.';
    } finally {
      busy = false;
      controls();
    }
  }
  document.querySelector('#vote-open').onclick = () => {
    poll.showModal();
    update();
  };
  poll.querySelector('.thread-top button').onclick = () => poll.close();
  window.addEventListener('hashchange', () => poll.close());
  form.onchange = () => { status.textContent = ''; controls(); };
  form.onsubmit = event => {
    event.preventDefault();
    if (!cast.disabled) update(form.elements.course.value);
  };
  withdraw.onclick = () => update('');
})();
