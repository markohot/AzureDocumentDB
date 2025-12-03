// Tag Autocomplete Implementation
// Demonstrates client-side integration with DocumentDB aggregation pipeline

(function() {
  console.log('[Tag Autocomplete] Script loaded');

  // Support both "tag" (search page) and "tags" (post form page)
  const tagInput = document.querySelector('input[name="tag"]') || document.querySelector('input[name="tags"]');
  console.log('[Tag Autocomplete] Found tag input:', tagInput);

  if (!tagInput) {
    console.log('[Tag Autocomplete] No tag/tags input found on this page');
    return; // Only run on pages with tag input
  }

  // Create autocomplete dropdown container
  const dropdown = document.createElement('div');
  dropdown.className = 'tag-autocomplete-dropdown';
  dropdown.style.display = 'none';
  tagInput.parentElement.style.position = 'relative';
  tagInput.parentElement.appendChild(dropdown);
  console.log('[Tag Autocomplete] Dropdown created and attached');

  let currentFocus = -1;
  let debounceTimer;

  // Debounce function to avoid excessive API calls
  function debounce(func, delay) {
    return function(...args) {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => func.apply(this, args), delay);
    };
  }

  // Fetch tag suggestions from API
  async function fetchSuggestions(query) {
    console.log('[Tag Autocomplete] Fetching suggestions for query:', query);
    try {
      const url = `/api/tags/suggest?q=${encodeURIComponent(query)}`;
      console.log('[Tag Autocomplete] API URL:', url);
      const response = await fetch(url);
      console.log('[Tag Autocomplete] API response status:', response.status);
      if (!response.ok) throw new Error('Failed to fetch suggestions');
      const data = await response.json();
      console.log('[Tag Autocomplete] Received suggestions:', data);
      return data;
    } catch (error) {
      console.error('[Tag Autocomplete] Error fetching tag suggestions:', error);
      return [];
    }
  }

  // Display suggestions in dropdown
  function displaySuggestions(suggestions) {
    console.log('[Tag Autocomplete] Displaying suggestions:', suggestions);
    dropdown.innerHTML = '';
    currentFocus = -1;

    if (suggestions.length === 0) {
      console.log('[Tag Autocomplete] No suggestions to display, hiding dropdown');
      dropdown.style.display = 'none';
      return;
    }

    suggestions.forEach((item, index) => {
      const div = document.createElement('div');
      div.className = 'tag-autocomplete-item';
      div.innerHTML = `
        <span class="tag-name">${item.tag}</span>
        <span class="tag-count">${item.count} post${item.count !== 1 ? 's' : ''}</span>
      `;

      div.addEventListener('click', function() {
        console.log('[Tag Autocomplete] Tag selected:', item.tag);
        tagInput.value = item.tag;
        dropdown.style.display = 'none';
      });

      dropdown.appendChild(div);
    });

    dropdown.style.display = 'block';
    console.log('[Tag Autocomplete] Dropdown shown with', suggestions.length, 'items');
  }

  // Handle keyboard navigation
  function handleKeyboardNavigation(e) {
    const items = dropdown.querySelectorAll('.tag-autocomplete-item');

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      currentFocus++;
      if (currentFocus >= items.length) currentFocus = 0;
      setActive(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      currentFocus--;
      if (currentFocus < 0) currentFocus = items.length - 1;
      setActive(items);
    } else if (e.key === 'Enter') {
      if (currentFocus > -1 && items[currentFocus]) {
        e.preventDefault();
        items[currentFocus].click();
      }
    } else if (e.key === 'Escape') {
      dropdown.style.display = 'none';
    }
  }

  // Set active item in dropdown
  function setActive(items) {
    items.forEach((item, index) => {
      item.classList.toggle('active', index === currentFocus);
    });
  }

  // Event listener for input
  console.log('[Tag Autocomplete] Attaching input event listener');
  tagInput.addEventListener('input', debounce(async function(e) {
    const query = e.target.value.trim();
    console.log('[Tag Autocomplete] Input event fired, query:', query);

    if (query.length < 1) {
      console.log('[Tag Autocomplete] Query too short, hiding dropdown');
      dropdown.style.display = 'none';
      return;
    }

    const suggestions = await fetchSuggestions(query);
    displaySuggestions(suggestions);
  }, 300));

  // Event listener for keyboard navigation
  tagInput.addEventListener('keydown', handleKeyboardNavigation);

  // Close dropdown when clicking outside
  document.addEventListener('click', function(e) {
    if (!tagInput.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.style.display = 'none';
    }
  });
})();
