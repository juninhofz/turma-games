'use strict';
/* FOGO LIVRE — cartas por nível (1 Flerte, 2 Quente, 3 Pegando Fogo), no clima de ficantes.
 * Tipos: P pergunta, F foto, V voz, C frase, D desafio, W vontade do outro.
 * As fotos são mandadas pelo WhatsApp de vocês: nada passa pelo servidor.
 */
const CARDS = {
  1: {
    P: [
      'O que você reparou primeiro em mim?',
      'Qual foi a primeira vez que você pensou "eu quero ficar com essa pessoa"?',
      'O que eu faço que te deixa com vontade de me ver?',
      'Qual parte do meu corpo você mais repara?',
      'Qual foi o melhor beijo que eu já te dei?',
      'O que você pensa de mim quando a gente fica dias sem se ver?',
      'Qual roupa minha você mais curte?',
      'Você já ficou me stalkeando nas redes? Confessa o que viu.',
      'Qual foi a mensagem minha que mais mexeu com você?',
      'Se eu aparecesse aí agora, você deixava eu entrar?',
      'O que você responderia se eu te chamasse agora pra sair?',
      'De 0 a 10, quanto você gosta de ficar comigo? Explica o número.'
    ],
    F: [
      'Manda uma selfie agora, do jeito que você está, sem ajeitar nada.',
      'Manda foto do seu sorriso mais safado.',
      'Manda foto mandando um beijo.',
      'Manda foto do seu pé.',
      'Manda foto da sua orelha bem de pertinho.',
      'Manda foto do lugar onde você está agora.',
      'Manda uma foto antiga sua que eu nunca vi.',
      'Manda foto do seu olhar mais provocante.',
      'Manda foto da sua boca.',
      'Manda foto do look que você usaria para me encontrar hoje.',
      'Manda foto da sua careta mais feia, sem direito a apagar.',
      'Manda foto da sua mão, do jeito que você me puxaria.'
    ],
    V: [
      'Manda um áudio dizendo 3 coisas que você curte em mim.',
      'Canta um pedaço de uma música que te lembra de mim.',
      'Fala meu nome do jeito mais charmoso que conseguir.',
      'Grava um "boa noite" bem provocante.',
      'Conta o nosso primeiro beijo do seu ponto de vista.',
      'Imita o jeito que eu falo quando estou te provocando.',
      'Fala meu nome de 3 jeitos: fofo, bravo e com vontade.',
      'Faz uma cantada inventada na hora, sem parar para pensar.',
      'Fala o que você faria se a gente se encontrasse hoje.',
      'Conta qual foi o dia em que você mais quis me ver.'
    ],
    C: [
      'Complete: "Quando você me beija, eu..."',
      'Complete: "Eu nunca te falei, mas..."',
      'Complete: "O seu cheiro me deixa..."',
      'Complete: "A coisa mais gostosa em você é..."',
      'Complete: "Se eu pudesse te chamar agora, a gente ia..."',
      'Complete: "Eu fico com ciúme quando..."',
      'Diga a cantada mais brega que você conhece, olhando para a câmera.',
      'Diga uma frase que você quer ouvir de mim hoje.',
      'Complete: "O beijo perfeito com você seria..."',
      'Complete: "Eu fico pensando em você quando..."'
    ],
    D: [
      'Manda um vídeo de 5 segundos mandando beijo.',
      'Manda o último print que você tirou de uma conversa nossa.',
      'Manda um vídeo dançando por 10 segundos.',
      'Me chama de um apelido safado até o fim do jogo.',
      'Escolhe uma música para tocar quando a gente se encontrar.',
      'Manda uma figurinha que resume o que você está sentindo agora.',
      'Fica 30 segundos me olhando pela câmera sem rir.',
      'Manda um vídeo de 5 segundos piscando para mim.',
      'Conta qual foi a última vez que você pensou em mim, e o que pensou.',
      'Marca agora o dia do nosso próximo encontro.'
    ]
  },
  2: {
    P: [
      'Qual foi o momento mais quente que a gente já viveu?',
      'O que eu faço que te deixa arrepiado(a)?',
      'Onde você mais gosta de ser beijado(a)?',
      'Você prefere que eu te provoque devagar ou que eu vá direto ao ponto?',
      'Qual roupa você queria me ver usando só para você?',
      'Qual foi o sonho mais ousado que você já teve comigo?',
      'Em qual lugar diferente você queria me beijar?',
      'O que te deixa com vontade de mim na hora?',
      'Qual parte do meu corpo te deixa com mais vontade, e por quê?',
      'Você já pensou em mim num momento nada apropriado? Quando?',
      'Qual é o meu cheiro que mais te provoca?',
      'O que você queria que eu sussurrasse no seu ouvido?',
      'Quanto tempo você aguenta sem me ver antes de me chamar?',
      'O que você pensa quando vê uma foto minha?',
      'Qual foi a mensagem mais safada que você quase me mandou e apagou?'
    ],
    F: [
      'Manda foto mordendo o lábio.',
      'Manda foto do seu pescoço.',
      'Manda foto da sua boca bem de pertinho.',
      'Manda foto deitado(a) na cama, do jeito que você me esperaria.',
      'Manda foto de costas, fazendo charme.',
      'Manda foto do seu ombro com a alça caída.',
      'Manda selfie com o olhar mais safado que conseguir.',
      'Manda foto do seu perfume favorito e conta onde você passa.',
      'Manda foto das suas pernas.',
      'Manda foto da sua tatuagem ou da sua pinta favorita.',
      'Manda foto do pijama que você vai dormir hoje.',
      'Manda foto no espelho com a roupa mais justa que você tiver.'
    ],
    V: [
      'Manda um áudio sussurrando meu nome bem devagar.',
      'Fala baixinho no microfone o que você está com vontade agora.',
      'Fala com voz sedutora: "Hoje você não me escapa."',
      'Descreve bem devagar a roupa que você está usando.',
      'Fala 3 coisas que você faria se eu chegasse aí agora.',
      'Imita a sua voz de quando está com vontade de mim.',
      'Me provoca por 15 segundos sem falar nenhum palavrão.',
      'Fala a cantada mais ousada que você conhece.',
      'Respira fundo e fala "tô com vontade de você" do jeito mais quente possível.',
      'Conta a lembrança nossa que mais te esquenta.'
    ],
    C: [
      'Complete: "Quando você me olha daquele jeito, eu..."',
      'Complete: "O lugar mais ousado onde eu queria te beijar é..."',
      'Complete: "Hoje eu queria que você..."',
      'Complete: "A primeira coisa que eu faria se você estivesse aqui seria..."',
      'Complete: "Eu fico louco(a) quando você..."',
      'Complete: "A minha fantasia mais leve com você é..."',
      'Diga uma frase proibida em público, mas liberada aqui.',
      'Complete: "Você não faz ideia do quanto eu queria..."',
      'Complete: "A sua roupa que mais me provoca é..."',
      'Complete: "Se eu pudesse te prender por uma noite inteira, eu..."'
    ],
    D: [
      'Manda um vídeo de 5 segundos fazendo a cara mais safada que conseguir.',
      'Escreve uma mensagem provocante e manda só daqui a 1 hora.',
      'Escolhe uma peça de roupa sua e avisa que eu vou ver ela no próximo encontro.',
      'Escreve num papel o que você quer fazer no próximo encontro, tira foto e só me mostra no fim do jogo.',
      'Manda um vídeo tirando o casaco bem devagar.',
      'Passa perfume agora e conta onde passou.',
      'Faz uma pose de capa de revista e manda foto.',
      'Fica 30 segundos me encarando pela câmera, mordendo o lábio.',
      'Manda uma lista com 3 lugares onde você queria me beijar.',
      'Escolhe a música que vai tocar no nosso próximo encontro e manda agora.'
    ]
  },
  3: {
    P: [
      'Qual fantasia comigo você nunca me contou?',
      'Qual foi a vez que você mais teve vontade de mim e não pôde fazer nada?',
      'O que você quer que eu faça assim que eu chegar no nosso próximo encontro?',
      'Qual é a sua roupa íntima favorita para usar comigo?',
      'Qual o lugar mais ousado onde você toparia ficar comigo?',
      'O que você acha mais provocante em mim que eu nem sei?',
      'Qual palavra minha te deixa louco(a)?',
      'Quanto tempo você aguentaria eu te provocando sem encostar em você?',
      'Em qual parte do seu corpo você quer mais atenção minha?',
      'Qual a coisa mais ousada que você já pensou em fazer comigo?',
      'Se você mandasse em mim por uma noite, qual seria a primeira ordem?',
      'O que você imaginou comigo da última vez que ficou com vontade?',
      'Qual é a sua posição favorita?',
      'Qual foi o lugar mais louco onde você já transou?',
      'Qual foi a maior loucura que você já fez entre quatro paredes?',
      'Quanto tempo durou a sua noite mais longa?',
      'Quantas vezes numa noite foi o seu recorde?',
      'O que você nunca experimentou e tem curiosidade de experimentar?',
      'O que eu faço que você queria que eu fizesse mais vezes?',
      'O que você nunca teve coragem de me pedir?',
      'Qual foi a vez que você quase foi pego(a) no flagra?',
      'Você prefere de manhã, de tarde ou de madrugada? Por quê?',
      'Qual foi a mensagem mais ousada que você já mandou para alguém?',
      'Você já fantasiou com algum lugar público? Qual?',
      'De 0 a 10, quanto você está com vontade de mim agora? Explica o número.',
      'Como foi a sua primeira vez?',
      'Qual é o seu ponto mais sensível, aquele que te desmonta?',
      'Você é mais de mandar ou de obedecer?',
      'Qual foi a coisa mais safada que você já falou na hora H?',
      'Qual é a sua maior fraqueza na cama?'
    ],
    F: [
      'Manda foto com a roupa mais safada que você tiver.',
      'Manda foto de lingerie, ou de cueca, do jeito que você quiser.',
      'Manda foto só de toalha, saindo do banho.',
      'Manda foto da sua roupa íntima favorita em cima da cama.',
      'Manda foto de costas, de roupa íntima.',
      'Manda foto deitado(a) na cama com o olhar mais provocante.',
      'Manda foto vestido(a) só com uma camiseta larga.',
      'Manda foto da sua barriga.',
      'Manda foto com decote ou com a camisa aberta.',
      'Manda foto com a roupa que você usaria para me receber hoje.',
      'Manda foto das pernas cruzadas, do jeito mais provocante.',
      'Manda foto no espelho com a pose mais ousada que você conseguir, sem tirar nada.'
    ],
    V: [
      'Conta, bem devagar, como você me receberia hoje.',
      'Fala com a voz mais quente que conseguir: "Vem cá."',
      'Descreve a roupa íntima que você está usando agora.',
      'Conta em 20 segundos o que você faria comigo se tivesse 5 minutos sozinhos.',
      'Sussurra a sua fantasia favorita comigo.',
      'Fala 3 ordens que você me daria esta noite.',
      'Fala com voz provocante: "Eu sei exatamente o que você quer."',
      'Respira bem perto do microfone e termina falando meu nome.',
      'Conta qual foi a nossa melhor noite, e por quê.',
      'Fala sem rir: "Você vai pagar caro por me provocar assim."'
    ],
    C: [
      'Complete: "Na próxima vez que eu te ver, eu vou..."',
      'Complete: "A minha fantasia mais ousada com você é..."',
      'Complete: "Eu queria que você me pegasse..."',
      'Complete: "O que mais me deixa com vontade em você é..."',
      'Complete: "Se eu fosse seu(sua) por uma noite, você podia..."',
      'Diga a frase mais safada que você conseguir, sem vergonha.',
      'Complete: "Eu nunca te pedi, mas queria muito que você..."',
      'Complete: "Quando a gente está sozinho, eu adoro quando você..."',
      'Complete: "Hoje eu estou com vontade de..."',
      'Complete: "O lugar do meu corpo que mais sente a sua falta é..."'
    ],
    D: [
      'Escolhe a roupa que o outro vai usar no próximo encontro.',
      'Manda um vídeo de 10 segundos dançando de um jeito sensual.',
      'Escreve um vale "uma noite do meu jeito" num papel e manda foto.',
      'Manda uma lista com 3 coisas que você quer experimentar comigo.',
      'Manda um vídeo de 5 segundos mordendo o lábio e piscando.',
      'O outro faz um pedido agora e você cumpre no próximo encontro.',
      'Manda um vídeo tirando uma peça de roupa de cima, bem devagar.',
      'Fecha os olhos por 30 segundos enquanto o outro fala o que quiser no microfone.',
      'Marca agora o próximo encontro e resume em 3 palavras o que vai rolar.',
      'Manda foto de algo que você quer usar comigo: perfume, roupa ou óleo de massagem.'
    ]
  }
};
const WISH = [
  'O outro inventa um desafio para você agora.',
  'O outro faz qualquer pergunta e você responde com toda a verdade.',
  'O outro escolhe uma foto para você mandar, dentro do que vocês combinaram.',
  'O outro escolhe uma frase para você falar no microfone do jeito que ele(a) quiser.',
  'O outro escolhe: você manda um áudio ou um vídeo curto agora.'
];
const PRIZES = {
  1: ['Vale um rolê escolhido por quem venceu', 'Vale uma massagem de 15 minutos', 'Vale escolher o filme e o lanche do próximo encontro', 'Vale um beijo do jeito de quem venceu'],
  2: ['Vale uma massagem de 20 minutos, do jeito de quem venceu', 'Vale escolher a roupa do outro no próximo encontro', 'Vale um banho juntos', 'Vale um pedido que o outro não pode recusar'],
  3: ['Vale uma noite inteira do jeito de quem venceu', 'Vale escolher a roupa íntima do outro no próximo encontro', 'Vale três pedidos que o outro não pode recusar', 'Vale realizar uma fantasia de quem venceu, dentro do combinado']
};
module.exports = { CARDS, WISH, PRIZES };
