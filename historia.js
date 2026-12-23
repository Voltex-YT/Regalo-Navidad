// ============================================================================
//  HISTORIA.JS  --  AQUI ES DONDE TU EDITAS TODO EL GUION
// ============================================================================
//  Solo necesitas tocar las secciones marcadas con  [EDITA 1], [EDITA 2], etc.
//  - Usa {nombre} en cualquier texto y se reemplaza por el nombre de la persona
//    (por defecto "Julisa"; tambien puedes usar  navidad.html?para=Otro ).
//  - Los mensajes largos se parten solos en "paginas" de 5 lineas.
//  - En textos de varias lineas usa \n para el salto de linea.
// ============================================================================

const HISTORIA = {
  destinatario:
    new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("para") || "Julisa",

  // --------------------------------------------------------------------------
  // [EDITA 1]  NOMBRES Y COLORES (el color es el de la etiqueta del dialogo)
  // --------------------------------------------------------------------------
  santa:     { nombre: "Santa Claus",  color: "#ff6b6b" },
  personaje: { nombre: "N E R I A", color: "#ff0000" },

  // --------------------------------------------------------------------------
  // [EDITA 2]  CONVERSACION EN LA HABITACION (Santa y El Centinela)
  //   quien: "santa" | "personaje" | "narrador"
  // --------------------------------------------------------------------------
  dialogo: [
    { quien: "narrador", texto: "En visperas de Navidad, la chimenea cruje y un extraño llega a la casa de Santa" },
    { quien: "narrador", texto: "Desesperado por entregar un regalo muy especial" },
    { quien: "personaje", texto: "Hola Santa, soy N E R I A, tal vez no me conozcas pero..." },
    { quien: "santa", texto: "HO, HO , HO. Pero claro q te conozco N E R I A" },
    { quien: "santa", texto: "Dime q te trae a mi humilde choza, debe ser muy importante si viajaste solo hasta aquí con este frio" },
    { quien: "santa", texto: "¿Gustas galletas y leche caliente?" },
    { quien: "personaje", texto: "Gracias Santa, estoy bien" },
    { quien: "personaje", texto: "Pero si necesito un enorme favor. ¿Conoces a {nombre}?" },
    { quien: "santa", texto: "{nombre}... {nombre}... {nombre}" },
    { quien: "santa",     texto: "Pero claro q la conozco, ¿está todo bien con ella?" },
    { quien: "personaje", texto: "Si todo bien, perdí la noción del tiempo y no pude entregarle su regalo de navidad. Me preguntaba si podrías ayudarme a entregarlo " },
    { quien: "personaje", texto: "Espero q no sea tarde" },
    { quien: "santa",     texto: "Ay niño olvidadizo! Te ayudaré solo esta vez, debemos apresurarnos antes de que sea más tarde. Necesito q tú me ayudes, pilotarás el trineo " },
    { quien: "santa",     texto: "NO QUIERO RAYONES" },
    { quien: "personaje",     texto: "Bien, vamos" },
  ],

  // --------------------------------------------------------------------------
  // [EDITA 3]  PERGAMINO DE LA MISION
  // --------------------------------------------------------------------------
  mision: {
    objetivo: "Encontrar a {nombre} y ayudar a q reciba el regalo de N E R I A",
    lugar:    "Por todo el pueblo. Puede estar en cualquier parte.",
    mensaje:  "Dile q N E R I A no se olvidó de su regalo.",
  },

  // --------------------------------------------------------------------------
  // [EDITA 4]  FRASE AL ACEPTAR LA MISION
  // --------------------------------------------------------------------------
  despedida: "La misión está en marcha. ¡Al trineo, que {nombre} nos espera!",

  // --------------------------------------------------------------------------
  // [EDITA 5]  TEXTO MIENTRAS VUELA EL TRINEO
  // --------------------------------------------------------------------------
  trineo: {
    texto: "Santa Claus y N E R I A despegan sobre los tejados nevados. Abajo, el pueblo duerme entre luces de colores... y en alguna parte está {nombre}.",
  },

  // --------------------------------------------------------------------------
  // [EDITA 6]  BUSQUEDA CON BOTONES (maximo 4 lugares)
  //   El lugar con  correcto: true  es donde esta Julisa.
  //   Puedes cambiar nombres (cortos, max ~19 letras), pistas y el orden.
  // --------------------------------------------------------------------------
  busqueda: {
    intro: "Santa me confió el trineo para buscarla. ¿Dónde estará {nombre}? Elige a dónde volar.",
    lugares: [
      { nombre: "LA PLAZA",      pista: "Solo hay luces y un muñeco de nieve... aquí no está. Probemos en otro lugar.", correcto: false },
      { nombre: "LA CAFETERÍA",  pista: "Huele a chocolate caliente, pero nadie la ha visto por aquí.", correcto: false },
      { nombre: "EL PARQUE",     pista: "Hay huellas en la nieve... pero se pierden rumbo al camino de su casa.", correcto: false },
      { nombre: "SU CASA",       pista: "Las huellas terminan aquí, debe ser aquí. Santa, puedes ir a revisar? .", correcto: true },
    ],
  },

  // --------------------------------------------------------------------------
  // [EDITA 7]  ESCENA FINAL: EL CENTINELA TE MIRA A TI (a traves de la pantalla)
  //   quien: "julisa" | "personaje" | "narrador" | "santa"
  // --------------------------------------------------------------------------
  encuentro: [
    { quien: "narrador", texto: "El trineo se detiene frente a la ventana. Santa Claus baja del trineo y entra a la casa buscandote hasta q te encuentra." },
    { quien: "santa",    texto: "¡Ho, ho, ho! Siento haberte asustado mi niña" },
    { quien: "santa",    texto: "Por si no sabes quien soy, soy Robert Pattinson Ho Ho Ho" },
    { quien: "santa",    texto: "Q va, Soy Santa Claus" },
    { quien: "santa",    texto: "Un amigo y yo traemos algo especial para ti, necesitaamos q salgas para recibirlo" },
  ],

  // --------------------------------------------------------------------------
  // [EDITA 7B]  SANTA ENTREGA LA CAJA (despues de la escena final, antes de abrirla)
  //   quien: "santa" | "personaje" | "narrador"
  //   Si borras todas las lineas, esta escena se salta.
  // --------------------------------------------------------------------------
  entrega: [
    { quien: "narrador",  texto: "Santa ayuda a {nombre} a salir cubriendola del frio y te muestra una caja con un moño dorado. A su lado, N E R I A observando." },
    { quien: "personaje", texto: "Misión cumplida, Santa. La encontramos." },
    { quien: "personaje", texto: "Perdoname Ju, me apendejé pero nuestro amigo me hizo un paro y me ayudó a entregarte tu regalo " },
    { quien: "santa",     texto: "¡Ho, ho, ho! Buen trabajo, amigo mío." },
    { quien: "santa",     texto: "{nombre}, esta caja contiene una sorpresa, con todo el cariño del Polo Norte y de tu amigo." },
    { quien: "santa",     texto: "Anda, ábrela." },
  ],

  // --------------------------------------------------------------------------
  // [EDITA 8]  LA CAJA (etiqueta que se ve en la tapa) Y LA CARTA PERSONALIZADA
  // --------------------------------------------------------------------------
  caja: { etiqueta: "PARA {nombre}" },

  carta: {
    titulo: "Querida {nombre},",
    texto:
      "Es muy raro q yo haga un proyecto para estas fechas xq siempre trato de dejar la compu por mi salud mental xd.\n\n" +
      "Sin embargo, eres una persona muy especial para mi y no quería dejarte sin un regalo de navidad. Asi q feliz navidad!. Quiero darte las gracias por haber estado presente aunq haya sido poco tiempo el q convivimos," +
      " llegaste a ser alguien importante en mi vida. Se q no siempre he sido una buena amistad y q a veces puedo llegar a ser chingaquedito.\n\n" +
      "Pero eso es mi forma de demostrar cariño (muy estupido lo se), y pido disculpas si en algún momento he llegado a pasarme un poco. Solo quiero q sepas q te quiero mucho y espero q se te cumplan todos tus deseos. " +
      "Eres una gran mujer q se merece todo lo bueno del mundo.\n\n" + "Sigue celebrando xq ya con tus 89 años debe ser dificl con tantos dolores JAJAJAJ\n\n " +
      "TE QUIERO MUCHO JU❤️\n\n\n\n"+"P.D: Te debo una coquita con un moñito de regalo de navidad JAJAJA",
    
    firma: "Con cariño y mucho amor,\n— N E R I A",
  },
};
