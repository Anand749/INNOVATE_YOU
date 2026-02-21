/* Shared navbar injector + auth state rendering */
function renderNavbar(activeLink = '') {
    const user = getUser();
    const loggedIn = isLoggedIn();

    const adminLink = (user?.role === 'super-admin' || user?._adminRole)
        ? `<a href="/admin-dashboard.html" class="navbar-links-item">Admin</a>` : '';

    return `
  <nav class="navbar">
    <div class="navbar-inner">
      <a href="/" class="navbar-brand">
        <div class="logo-icon">🏛️</div>
        Civic<span class="brand-accent">Pulse</span>
      </a>
      <div class="navbar-links">
        <a href="/index.html" class="${activeLink === 'feed' ? 'active' : ''}">Feed</a>
        <a href="/leaderboard.html" class="${activeLink === 'leaderboard' ? 'active' : ''}">Leaderboard</a>
        <a href="/emergency.html" class="${activeLink === 'emergency' ? 'active' : ''}">Emergency</a>
        ${adminLink}
        ${loggedIn
            ? `<a href="/profile.html" class="${activeLink === 'profile' ? 'active' : ''}">
               <i class="fa-solid fa-user"></i> ${user?.firstName || 'Profile'}
             </a>
             <a href="/raise-complaint.html" class="btn-nav btn">+ Report</a>`
            : `<a href="/login.html" class="${activeLink === 'login' ? 'active' : ''}">Login</a>
             <a href="/register.html" class="btn-nav btn">Register</a>`
        }
      </div>
    </div>
  </nav>`;
}
window.renderNavbar = renderNavbar;
