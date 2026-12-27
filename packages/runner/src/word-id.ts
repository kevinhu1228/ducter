// D1197: a task's id is three short words (`calm-otter-lamp`), not eight random characters: it names the task's
// folders and stands in paths, logs and commands, where a person reads it, says it and tells two apart.
// The words mean nothing about the task (its title does that, and it changes). Ids from before stay as they are.
import { randomInt } from "node:crypto";

const LIKE = "airy amber apt aqua ashen bold brave breezy bright brisk calm candid cheery chill civil clear clever coral cosy crisp dapper deft dewy eager early easy even fair fancy fleet fond frank free fresh gentle giddy glad golden grand green handy happy hardy hazel honest humble indigo ivory jade jolly keen kind lemon light lilac lively loyal lucid lucky lunar mellow merry mild minty misty modest neat nimble noble olive opal patient peach pearl plucky plum polite prime proud quick quiet rapid ready rosy ruby rustic sage sandy satin serene sharp silver simple sleek snug solar spry steady still sturdy sunny swift tawny teal tidy tranquil trim true upbeat velvet violet vivid warm wavy wise witty young zesty".split(" ");
const WHO = "badger beaver bee bison bunny camel cat chick cicada civet cod condor coot corgi coyote crab crane cricket crow cub cuckoo deer dingo dove duck eagle eel egret elk emu falcon fawn ferret finch flamingo fox frog gecko gibbon gopher goose grouse gull hare hawk hedgehog heron hippo horse husky ibex ibis iguana jackal jay kestrel kitten kiwi koala lamb lark lemur lion lizard llama loon lynx magpie marmot marten mole moose moth mouse newt ocelot octopus oriole osprey otter owl ox panda parrot pelican penguin pigeon pika plover pony puffin pup quail rabbit raccoon raven robin salmon seal shrimp sloth snail sparrow squid stork swallow swan tern tiger toad toucan trout turtle walrus whale wombat wren yak zebra".split(" ");
const WHAT = "acorn anchor apron arch atlas bamboo banjo barn basket beacon bell bench berry birch blossom boat bonnet book bowl branch bridge brook broom bucket button cabin candle canoe canyon castle cedar cello chalk chime cliff cloud clover comet compass cove cup daisy delta desk dome drum dune fern ferry field flute forest fountain garden glade globe harbor harp hill island ivy kettle kite ladder lagoon lake lamp lantern leaf lighthouse lily loom maple map marble meadow mill mirror moon mountain oak oasis orbit orchard paddle page paper path pebble pencil piano pier pillow pine planet pocket pond porch prairie quilt raft reef ribbon ridge river rocket saddle sail scarf shell spoon spring star stone summit table tent thimble tower trail tulip valley violin wagon willow window yarn".split(" ");

export const ID_WORDS = [LIKE, WHO, WHAT] as const;

/** Three words no task here has: `taken` says which are. */
export function wordId(taken?: (id: string) => boolean): string {
  for (;;) {
    const id = ID_WORDS.map((l) => l[randomInt(l.length)]!).join("-");
    if (!taken?.(id)) return id;
  }
}
