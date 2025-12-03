// Search Query Autocomplete Implementation
// Demonstrates client-side integration with DocumentDB text search

(function() {
  console.log('[Search Autocomplete] Script loaded');

  const searchInput = document.querySelector('input[name="q"]');
  console.log('[Search Autocomplete] Found search input:', searchInput);

  if (!searchInput) {
    console.log('[Search Autocomplete] No search input found on this page');
    return;
  }

  // Create autocomplete dropdown container
  const dropdown = document.createElement('div');
  dropdown.className = 'search-autocomplete-dropdown';
  dropdown.style.display = 'none';
  searchInput.parentElement.style.position = 'relative';
  searchInput.parentElement.appendChild(dropdown);
  console.log('[Search Autocomplete] Dropdown created and attached');

  let currentFocus = -1;
  let debounceTimer;

  // Debounce function to avoid excessive API calls
  function debounce(func, delay) {
    return function(...args) {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => func.apply(this, args), delay);
    };
  }

  // Fetch search suggestions from API
  async function fetchSuggestions(query) {
    console.log('[Search Autocomplete] Fetching suggestions for query:', query);
    try {
      const url = `/api/search/suggest?q=${encodeURIComponent(query)}`;
      console.log('[Search Autocomplete] API URL:', url);
      const response = await fetch(url);
      console.log('[Search Autocomplete] API response status:', response.status);
      if (!response.ok) throw new Error('Failed to fetch suggestions');
      const data = await response.json();
      console.log('[Search Autocomplete] Received suggestions:', data);
      return data;
    } catch (error) {
      console.error('[Search Autocomplete] Error fetching suggestions:', error);
      return [];
    }
  }

  // Display suggestions in dropdown
  function displaySuggestions(suggestions) {
    console.log('[Search Autocomplete] Displaying suggestions:', suggestions);
    dropdown.innerHTML = '';
    currentFocus = -1;

    if (suggestions.length === 0) {
      console.log('[Search Autocomplete] No suggestions to display, hiding dropdown');
      dropdown.style.display = 'none';
      return;
    }

    suggestions.forEach((item, index) => {
      const div = document.createElement('div');
      div.className = 'search-autocomplete-item';
      div.innerHTML = `<span class="search-title">${item.title}</span>`;

      div.addEventListener('click', function() {
        console.log('[Search Autocomplete] Title selected:', item.title);
        searchInput.value = item.title;
        dropdown.style.display = 'none';
        // Optionally trigger the search form
        searchInput.closest('form').submit();
      });

      dropdown.appendChild(div);
    });

    dropdown.style.display = 'block';
    console.log('[Search Autocomplete] Dropdown shown with', suggestions.length, 'items');
  }

  // Handle keyboard navigation
  function handleKeyboardNavigation(e) {
    const items = dropdown.querySelectorAll('.search-autocomplete-item');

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
  console.log('[Search Autocomplete] Attaching input event listener');
  searchInput.addEventListener('input', debounce(async function(e) {
    const query = e.target.value.trim();
    console.log('[Search Autocomplete] Input event fired, query:', query);

    if (query.length < 2) {
      console.log('[Search Autocomplete] Query too short, hiding dropdown');
      dropdown.style.display = 'none';
      return;
    }

    const suggestions = await fetchSuggestions(query);
    displaySuggestions(suggestions);
  }, 300));

  // Event listener for keyboard navigation
  searchInput.addEventListener('keydown', handleKeyboardNavigation);

  // Close dropdown when clicking outside
  document.addEventListener('click', function(e) {
    if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.style.display = 'none';
    }
  });
})();
