document.addEventListener('DOMContentLoaded', function () {
  var usuario = lerDadosSessao();

  if (!usuario) {
    redirecionar('login');
    return;
  }

  filtrarDashboardsPorPermissao(usuario);
});

function filtrarDashboardsPorPermissao(usuario) {
  document.querySelectorAll('.card_dashboard[data-permissoes]').forEach(function (card) {
    var permissoes = card.dataset.permissoes.split(',');
    var permitido = nivelUsuario(usuario) === 'Root' || permissoes.some(function (permissao) {
      return usuarioPossuiPermissao(usuario, permissao);
    });

    card.hidden = !permitido;
  });
}
