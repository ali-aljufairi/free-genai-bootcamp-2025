package main

import (
	"encoding/csv"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"

	"lang-portal/internal/handlers/trial"
)

const redeemURL = "https://sorami.aljufairi.org/pricing#trial"

func writeCodes(out io.Writer, count int) error {
	w := csv.NewWriter(out)
	if err := w.Write([]string{"Invitation", "Trial code", "Redeem at"}); err != nil {
		return err
	}
	for i := range count {
		if err := w.Write([]string{strconv.Itoa(i + 1), trial.GenerateCode(), redeemURL}); err != nil {
			return err
		}
	}
	w.Flush()
	return w.Error()
}

func run(args []string) error {
	flags := flag.NewFlagSet("trial-codes", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	count := flags.Int("count", 0, "Number of invitations")
	path := flags.String("out", "", "Absolute path to a new private CSV")
	if flags.Parse(args) != nil || flags.NArg() != 0 || *count < 1 || !filepath.IsAbs(*path) {
		return errors.New("usage: trial-codes -count 25 -out /absolute/path/codes.csv")
	}
	file, err := os.OpenFile(*path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return errors.New("cannot create a new private invitation file")
	}
	err = writeCodes(file, *count)
	if err == nil {
		err = file.Sync()
	}
	if closeErr := file.Close(); err != nil || closeErr != nil {
		if os.Remove(*path) != nil {
			return errors.New("could not finish or remove the incomplete invitation file")
		}
		return errors.New("could not write the invitation file")
	}
	return nil
}

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
