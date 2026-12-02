// Karma configuration file, see link for more information
// https://karma-runner.github.io/1.0/config/configuration-file.html

module.exports = function (config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('karma-coverage'),
    ],
    client: {
      jasmine: {
        // you can add configuration options for Jasmine here
        // the possible options are listed at https://jasmine.github.io/api/edge/Configuration.html
        // for example, you can disable the random execution with `random: false`
        // or set a specific seed with `seed: 4321`
      },
    },
    jasmineHtmlReporter: {
      suppressAll: true // removes the duplicated traces
    },
    coverageReporter: {
      dir: require('path').join(__dirname, './coverage/mural-de-jogos'),
      subdir: '.',
      reporters: [
        { type: 'html' },
        { type: 'text-summary' }
      ]
    },
    reporters: ['progress', 'kjhtml'],
    // A suíte às vezes caía no meio ("Disconnected, because no message in 30000 ms"): o padrão do karma desliga o
    // navegador com 30 s sem nenhuma notícia dele, e com a máquina ocupada (outra suíte, um build, o ng serve) um
    // teste pesado passava disso, cada vez num ponto. Agora ele espera até 3 min antes de desistir, e diz quais
    // testes passam de 8 s ("SLOW"), para achar quem segura o navegador em vez de só esperar mais
    browserNoActivityTimeout: 180000,
    browserDisconnectTimeout: 10000,
    captureTimeout: 120000,
    reportSlowerThan: 8000,
    browsers: ['Chrome'],
    restartOnFileChange: true
  });
};
